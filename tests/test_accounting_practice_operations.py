from datetime import date

import pytest
from django.core.exceptions import ValidationError
from django.test import Client

from apps.access.models import (
    AccountantAccessGrant,
    AccountingPracticeAssignment,
    AccountingPracticeReview,
    Role,
    RoleAssignment,
)
from apps.access.services import (
    accept_accountant_invitation,
    create_accountant_invitation,
    create_default_roles,
    get_permissions,
)
from apps.accounting.models import JournalEntry
from apps.core.tenancy import organization_context
from apps.organizations.models import BusinessType, Membership
from apps.accounts.models import User


pytestmark = pytest.mark.django_db
PASSWORD = "Str0ng-pass-123"


def setup_firm_client(firm_owner, firm, client, client_owner):
    firm.business_type = BusinessType.ACCOUNTING_FIRM
    firm.save(update_fields=["business_type"])
    Membership.objects.get_or_create(
        user=client_owner,
        organization=client,
        defaults={"status": Membership.Status.ACTIVE},
    )
    with organization_context(firm.id):
        create_default_roles(firm)
        RoleAssignment.objects.update_or_create(
            user=firm_owner,
            organization_id=firm.id,
            defaults={"role": Role.objects.get(name="Administrator")},
        )
        _invitation, token = create_accountant_invitation(
            invited_by=firm_owner,
            email=client_owner.email,
            requested_permissions=["accounting.journal.view", "reports.report.view"],
        )
    accept_accountant_invitation(
        token=token,
        accepted_by=client_owner,
        client_organization_id=client.id,
        approved_permissions=["accounting.journal.view", "reports.report.view"],
    )


def test_non_accounting_organizations_do_not_receive_practice_permissions(org_a):
    with organization_context(org_a.id):
        create_default_roles(org_a)
        manager = Role.objects.get(name="Manager")
        assert "accounting_practice.assignment.manage" not in manager.permissions
        assert "access.user.invite" not in manager.permissions
        assert "access.role.manage" not in manager.permissions


def add_accountant(firm, email="staff@example.com"):
    staff = User.objects.create_user(email=email, password=PASSWORD, full_name="Practice Accountant")
    Membership.objects.create(user=staff, organization=firm, status=Membership.Status.ACTIVE)
    with organization_context(firm.id):
        RoleAssignment.objects.create(user=staff, role=Role.objects.get(name="Accountant"))
    return staff


def test_client_permissions_require_an_active_firm_assignment(user_a, org_a, org_b):
    client_owner = User.objects.create_user(email="client@example.com", password=PASSWORD)
    setup_firm_client(user_a, org_a, org_b, client_owner)
    staff = add_accountant(org_a)

    staff_http = Client()
    staff_http.force_login(staff)
    denied = staff_http.get("/api/v1/me/", HTTP_X_ORGANIZATION_ID=str(org_b.id))
    assert denied.status_code == 403
    client_http = Client()
    client_http.force_login(client_owner)
    firm_data_denied = client_http.get(
        "/api/v1/accounting-practice/assignments/",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert firm_data_denied.status_code == 403
    with organization_context(org_b.id):
        assert get_permissions(staff) == set()

    with organization_context(org_a.id):
        assignment = AccountingPracticeAssignment.objects.create(
            client_organization=org_b,
            staff=staff,
            permissions=["accounting.journal.view"],
            assigned_by=user_a,
        )
    with organization_context(org_b.id):
        assert get_permissions(staff) == {"accounting.journal.view"}


def test_assignment_cannot_exceed_client_grant_or_staff_role(user_a, org_a, org_b):
    client_owner = User.objects.create_user(email="client@example.com", password=PASSWORD)
    setup_firm_client(user_a, org_a, org_b, client_owner)
    staff = add_accountant(org_a)

    with organization_context(org_a.id):
        with pytest.raises(ValidationError):
            AccountingPracticeAssignment.objects.create(
                client_organization=org_b,
                staff=staff,
                permissions=["accounting.journal.post"],
                assigned_by=user_a,
            )


def test_assignment_api_and_review_workflow_leave_client_journal_unposted(user_a, org_a, org_b):
    client_owner = User.objects.create_user(email="client@example.com", password=PASSWORD)
    setup_firm_client(user_a, org_a, org_b, client_owner)
    staff = add_accountant(org_a)
    with organization_context(org_b.id):
        journal = JournalEntry.objects.create(
            organization=org_b,
            entry_date=date(2026, 12, 1),
            reference="DRAFT-001",
            description="Monthly adjustment",
            currency="NGN",
            base_currency="NGN",
        )

    firm_client = Client()
    firm_client.force_login(user_a)
    assigned = firm_client.post(
        "/api/v1/accounting-practice/assignments/",
        data={
            "client_organization_id": str(org_b.id),
            "staff_user_id": str(staff.id),
            "permissions": ["accounting.journal.view"],
        },
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert assigned.status_code == 201, assigned.content

    staff_client = Client()
    staff_client.force_login(staff)
    client_me = staff_client.get(
        "/api/v1/me/",
        HTTP_X_ORGANIZATION_ID=str(org_b.id),
    )
    assert client_me.status_code == 200
    assert client_me.json()["permissions"] == ["accounting.journal.view"]

    created = firm_client.post(
        "/api/v1/accounting-practice/reviews/",
        data={
            "client_organization_id": str(org_b.id),
            "journal_id": str(journal.id),
            "assigned_to_user_id": str(staff.id),
        },
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert created.status_code == 201, created.content
    review_id = created.json()["id"]

    started = staff_client.patch(
        f"/api/v1/accounting-practice/reviews/{review_id}/",
        data={"status": "in_review", "review_notes": "Checking supporting documents."},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert started.status_code == 200, started.content
    approved = staff_client.patch(
        f"/api/v1/accounting-practice/reviews/{review_id}/",
        data={"status": "approved", "review_notes": "Evidence and coding reviewed."},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert approved.status_code == 200, approved.content
    assert approved.json()["status"] == AccountingPracticeReview.Status.APPROVED

    with organization_context(org_b.id):
        journal.refresh_from_db()
        assert journal.status == JournalEntry.Status.DRAFT

    revoked = firm_client.patch(
        f"/api/v1/accounting-practice/assignments/{assigned.json()['id']}/",
        data={"status": "revoked"},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert revoked.status_code == 200, revoked.content
    no_longer_visible = staff_client.get(
        "/api/v1/accounting-practice/reviews/",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert no_longer_visible.status_code == 200
    assert no_longer_visible.json() == []
    client_access_revoked = staff_client.get(
        "/api/v1/me/",
        HTTP_X_ORGANIZATION_ID=str(org_b.id),
    )
    assert client_access_revoked.status_code == 403
