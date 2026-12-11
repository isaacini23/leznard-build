import pytest
from django.core.exceptions import ValidationError

from apps.access.models import Role, RoleAssignment
from apps.access.services import create_default_roles
from apps.accounts.models import User
from apps.audit.models import AuditEvent
from apps.audit.services import record_event
from apps.core.tenancy import organization_context
from apps.organizations.models import Membership

pytestmark = pytest.mark.django_db


def add_administrator(org, user):
    with organization_context(org.id):
        create_default_roles(org)
        RoleAssignment.objects.update_or_create(
            organization_id=org.id,
            user=user,
            defaults={"role": Role.objects.get(name="Administrator")},
        )


def make_employee(org, email):
    with organization_context(org.id):
        create_default_roles(org)
        user = User.objects.create_user(email=email, password="pass12345!")
        Membership.objects.create(user=user, organization=org, status="active")
        RoleAssignment.objects.create(user=user, role=Role.objects.get(name="Employee"))
    return user


def test_audit_event_records_actor_and_tenant(org_a, user_a):
    with organization_context(org_a.id):
        event = record_event(
            actor=user_a,
            action="company.settings.updated",
            description="Company settings were updated.",
            object_type="organization",
            object_id=org_a.id,
            metadata={"fields": ["name"]},
        )
    assert event.organization_id == org_a.id
    assert event.actor == user_a
    assert event.actor_email == user_a.email
    assert event.metadata == {"fields": ["name"]}


def test_audit_events_are_immutable(org_a, user_a):
    with organization_context(org_a.id):
        event = record_event(actor=user_a, action="test.event", description="Test event")
        event.description = "tampered"
        with pytest.raises(ValidationError):
            event.save()
        with pytest.raises(ValidationError):
            event.delete()
        with pytest.raises(ValidationError):
            AuditEvent.objects.filter(pk=event.pk).update(description="bulk tamper")
        with pytest.raises(ValidationError):
            AuditEvent.objects.filter(pk=event.pk).delete()
        with pytest.raises(ValidationError):
            AuditEvent.unscoped.filter(pk=event.pk).update(description="unscoped bulk tamper")
        with pytest.raises(ValidationError):
            AuditEvent.unscoped.filter(pk=event.pk).delete()


def test_audit_endpoint_is_tenant_scoped(client, org_a, org_b, user_a):
    add_administrator(org_a, user_a)
    other_user = make_employee(org_b, "employee-b@example.com")
    with organization_context(org_a.id):
        record_event(actor=user_a, action="member.created", description="Alpha event")
    with organization_context(org_b.id):
        record_event(actor=other_user, action="member.created", description="Beta event")

    client.force_login(user_a)
    response = client.get("/api/v1/audit-events/", HTTP_X_ORGANIZATION_ID=str(org_a.id))
    assert response.status_code == 200, response.content
    assert response.json()["count"] == 1
    assert response.json()["results"][0]["description"] == "Alpha event"


def test_audit_endpoint_requires_audit_permission(client, org_a):
    employee = make_employee(org_a, "employee-audit@example.com")
    client.force_login(employee)
    response = client.get("/api/v1/audit-events/", HTTP_X_ORGANIZATION_ID=str(org_a.id))
    assert response.status_code == 403


def test_audit_endpoint_filters_and_paginates(client, org_a, user_a):
    add_administrator(org_a, user_a)
    with organization_context(org_a.id):
        for index in range(3):
            record_event(
                actor=user_a,
                action="member.created" if index < 2 else "company.settings.updated",
                description=f"Event {index}",
            )
    client.force_login(user_a)
    response = client.get(
        "/api/v1/audit-events/?action=member.created&page=1&page_size=1",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert response.status_code == 200
    assert response.json()["count"] == 2
    assert response.json()["page_size"] == 1
    assert len(response.json()["results"]) == 1


def test_audit_endpoint_rejects_invalid_dates(client, org_a, user_a):
    add_administrator(org_a, user_a)
    client.force_login(user_a)
    response = client.get(
        "/api/v1/audit-events/?date_from=not-a-date",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert response.status_code == 400
