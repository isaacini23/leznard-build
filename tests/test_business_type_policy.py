from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import User
from apps.core.tenancy import organization_context
from apps.organizations.models import BusinessTypeChange, Membership, Organization
from apps.properties.models import Property
from tests.test_properties import make_property, register, staff_client

pytestmark = pytest.mark.django_db


def register_company(client, **overrides):
    payload = {
        "email": "business-owner@example.com",
        "password": "Str0ng-pass-123",
        "full_name": "Business Owner",
        "company_name": "Example Company",
        "business_type": "real_estate",
    }
    payload.update(overrides)
    response = client.post("/api/v1/register/", payload, content_type="application/json")
    assert response.status_code == 201, response.content
    return User.objects.get(email=payload["email"]).memberships.get().organization


def test_registration_persists_selected_business_type_and_timestamp(client):
    organization = register_company(client)

    assert organization.business_type == "real_estate"
    assert organization.business_type_registered_at is not None
    assert abs((timezone.now() - organization.business_type_registered_at).total_seconds()) < 10


def test_owner_can_change_business_type_within_four_days_and_history_is_recorded(client):
    organization = register_company(client)
    response = client.patch(
        "/api/v1/organizations/current/",
        {"business_type": "construction", "business_type_reason": "The company now undertakes civil works."},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(organization.id),
    )

    assert response.status_code == 200, response.content
    organization.refresh_from_db()
    assert organization.business_type == "construction"
    with organization_context(organization.id):
        change = BusinessTypeChange.objects.get()
    assert change.previous_business_type == "real_estate"
    assert change.new_business_type == "construction"
    assert change.source == BusinessTypeChange.Source.OWNER
    assert change.changed_by.email == "business-owner@example.com"


def test_owner_cannot_change_business_type_after_four_days(client):
    organization = register_company(client)
    Organization.objects.filter(pk=organization.pk).update(
        business_type_registered_at=timezone.now() - timedelta(days=4, minutes=1)
    )

    response = client.patch(
        "/api/v1/organizations/current/",
        {"business_type": "construction"},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(organization.id),
    )

    assert response.status_code == 400, response.content
    organization.refresh_from_db()
    assert organization.business_type == "real_estate"
    with organization_context(organization.id):
        assert BusinessTypeChange.objects.count() == 0


def test_platform_superuser_can_override_expired_business_type(client):
    organization = register_company(client)
    Organization.objects.filter(pk=organization.pk).update(
        business_type_registered_at=timezone.now() - timedelta(days=10)
    )
    admin = User.objects.create_superuser(
        email="platform-admin@example.com",
        password="Str0ng-pass-123",
        full_name="Platform Admin",
    )
    client.force_login(admin)

    response = client.post(
        f"/api/v1/platform/organizations/{organization.id}/business-type/",
        {"business_type": "logistics", "reason": "Approved support request #123."},
        content_type="application/json",
    )

    assert response.status_code == 200, response.content
    organization.refresh_from_db()
    assert organization.business_type == "logistics"
    with organization_context(organization.id):
        change = BusinessTypeChange.objects.get()
    assert change.source == BusinessTypeChange.Source.PLATFORM_ADMIN
    assert change.changed_by == admin


def test_non_superuser_cannot_use_platform_business_type_override(client):
    organization = register_company(client)
    response = client.post(
        f"/api/v1/platform/organizations/{organization.id}/business-type/",
        {"business_type": "logistics"},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(organization.id),
    )
    assert response.status_code == 403


def test_platform_override_requires_a_nonblank_reason(client):
    organization = register_company(client)
    admin = User.objects.create_superuser(
        email="platform-no-reason@example.com",
        password="Str0ng-pass-123",
        full_name="Platform Admin",
    )
    client.force_login(admin)

    response = client.post(
        f"/api/v1/platform/organizations/{organization.id}/business-type/",
        {"business_type": "logistics", "reason": "   "},
        content_type="application/json",
    )

    assert response.status_code == 400, response.content
    with organization_context(organization.id):
        assert BusinessTypeChange.objects.count() == 0
    organization.refresh_from_db()
    assert organization.business_type == "real_estate"


def test_employee_cannot_change_business_type(client):
    organization = register_company(client)
    employee = staff_client(
        organization.id, "Employee", "ordinary-employee@example.com"
    )

    response = employee.patch(
        "/api/v1/organizations/current/",
        {"business_type": "construction"},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(organization.id),
    )

    assert response.status_code == 403
    organization.refresh_from_db()
    assert organization.business_type == "real_estate"


def test_suspended_administrator_cannot_change_business_type(client):
    organization = register_company(client)
    owner = User.objects.get(email="business-owner@example.com")
    Membership.objects.filter(
        organization=organization, user=owner
    ).update(status=Membership.Status.SUSPENDED)
    client.force_login(owner)

    response = client.patch(
        "/api/v1/organizations/current/",
        {"business_type": "construction"},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(organization.id),
    )

    assert response.status_code == 403
    organization.refresh_from_db()
    assert organization.business_type == "real_estate"


def test_business_type_history_is_isolated_between_companies(client):
    first = register_company(client)
    owner = User.objects.get(email="business-owner@example.com")
    client.force_login(owner)
    changed = client.patch(
        "/api/v1/organizations/current/",
        {"business_type": "construction"},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(first.id),
    )
    assert changed.status_code == 200, changed.content

    second_client, second_id = register("second-owner@example.com", "Second Company")
    history = second_client.get(
        "/api/v1/organizations/current/business-type-history/",
        HTTP_X_ORGANIZATION_ID=str(second_id),
    )

    assert history.status_code == 200, history.content
    assert history.json() == []


def test_business_type_change_preserves_existing_property_records(client):
    organization = register_company(client)
    owner = User.objects.get(email="business-owner@example.com")
    client.force_login(owner)
    property_payload = make_property(client, organization.id).json()
    property_id = property_payload["id"]

    response = client.patch(
        "/api/v1/organizations/current/",
        {"business_type": "construction"},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(organization.id),
    )

    assert response.status_code == 200, response.content
    organization.refresh_from_db()
    assert organization.business_type == "construction"
    with organization_context(organization.id):
        property_record = Property.objects.get(pk=property_id)
        assert property_record.organization_id == organization.id
        assert Property.objects.count() == 1


def test_platform_override_records_reason_and_actor(client):
    organization = register_company(client)
    Organization.objects.filter(pk=organization.pk).update(
        business_type_registered_at=timezone.now() - timedelta(days=10)
    )
    admin = User.objects.create_superuser(
        email="platform-auditor@example.com",
        password="Str0ng-pass-123",
        full_name="Platform Auditor",
    )
    client.force_login(admin)

    response = client.post(
        f"/api/v1/platform/organizations/{organization.id}/business-type/",
        {"business_type": "logistics", "reason": "Approved support ticket."},
        content_type="application/json",
    )

    assert response.status_code == 200, response.content
    with organization_context(organization.id):
        change = BusinessTypeChange.objects.get()
    assert change.changed_by == admin
    assert change.source == BusinessTypeChange.Source.PLATFORM_ADMIN
    assert change.reason == "Approved support ticket."
