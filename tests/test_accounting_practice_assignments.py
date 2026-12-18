import pytest
from django.test import Client
from django.utils import timezone
from datetime import timedelta
from django.core.exceptions import PermissionDenied, ValidationError

from apps.access.models import AccountantAccessGrant, ClientStaffAssignment, Invitation, Role, RoleAssignment
from apps.access.services import assign_client_staff, create_default_roles, get_permissions
from apps.accounts.models import User
from apps.core.tenancy import organization_context
from apps.organizations.models import BusinessType, Membership, Organization

pytestmark = pytest.mark.django_db


def _member(email, organization):
    user = User.objects.create_user(email=email, password="Str0ng-pass-123")
    Membership.objects.create(user=user, organization=organization, status=Membership.Status.ACTIVE)
    return user


def _grant(client, firm, owner, permissions):
    with organization_context(client.id):
        return AccountantAccessGrant.objects.create(
            accountant_organization=firm,
            permissions=permissions,
            granted_by=owner,
        )


def test_staff_requires_explicit_client_assignment_and_is_limited_to_assigned_permissions(org_a):
    firm = Organization.objects.create(name="Practice", business_type=BusinessType.ACCOUNTING_FIRM)
    owner = _member("owner@client.example", org_a)
    manager = _member("partner@firm.example", firm)
    staff = _member("staff@firm.example", firm)
    with organization_context(firm.id):
        create_default_roles(firm)
        RoleAssignment.objects.create(user=manager, role=Role.objects.get(name="Administrator"))
        accountant_role = Role.objects.get(name="Accountant")
        RoleAssignment.objects.create(user=staff, role=accountant_role)
    grant = _grant(
        org_a, firm, owner,
        ["accounting.journal.view", "accounting.journal.post", "reports.report.view"],
    )

    with organization_context(org_a.id):
        assert get_permissions(staff, org_a.id) == set()

    with organization_context(firm.id):
        assignment = assign_client_staff(
            client_organization_id=org_a.id,
            staff_user_id=staff.id,
            permissions=["accounting.journal.view", "reports.report.view"],
            assigned_by=manager,
        )
        assert assignment.status == ClientStaffAssignment.Status.ACTIVE

    with organization_context(org_a.id):
        assert get_permissions(staff, org_a.id) == {
            "accounting.journal.view", "reports.report.view"
        }
        assert get_permissions(manager, org_a.id) == set(grant.permissions)


def test_assignment_cannot_exceed_client_grant_or_staff_role(org_a):
    firm = Organization.objects.create(name="Practice", business_type=BusinessType.ACCOUNTING_FIRM)
    owner = _member("owner2@client.example", org_a)
    manager = _member("partner2@firm.example", firm)
    staff = _member("staff2@firm.example", firm)
    with organization_context(firm.id):
        create_default_roles(firm)
        RoleAssignment.objects.create(user=manager, role=Role.objects.get(name="Administrator"))
        limited = Role.objects.create(name="Read only", permissions=["accounting.journal.view"])
        RoleAssignment.objects.create(user=staff, role=limited)
    _grant(org_a, firm, owner, ["accounting.journal.view", "accounting.journal.post"])

    with organization_context(firm.id):
        with pytest.raises(ValidationError):
            assign_client_staff(
                client_organization_id=org_a.id,
                staff_user_id=staff.id,
                permissions=["unknown.permission"],
                assigned_by=manager,
            )
        with pytest.raises(PermissionDenied):
            assign_client_staff(
                client_organization_id=org_a.id,
                staff_user_id=staff.id,
                permissions=["accounting.journal.view", "accounting.journal.post"],
                assigned_by=manager,
            )


def test_assignment_is_firm_scoped_and_revocation_removes_client_access(org_a, org_b):
    firm = Organization.objects.create(name="Practice", business_type=BusinessType.ACCOUNTING_FIRM)
    owner = _member("owner3@client.example", org_a)
    manager = _member("partner3@firm.example", firm)
    staff = _member("staff3@firm.example", firm)
    with organization_context(firm.id):
        create_default_roles(firm)
        RoleAssignment.objects.create(user=manager, role=Role.objects.get(name="Administrator"))
        RoleAssignment.objects.create(user=staff, role=Role.objects.get(name="Accountant"))
    _grant(org_a, firm, owner, ["accounting.journal.view"])

    with organization_context(firm.id):
        assignment = assign_client_staff(
            client_organization_id=org_a.id,
            staff_user_id=staff.id,
            permissions=["accounting.journal.view"],
            assigned_by=manager,
        )
        assert ClientStaffAssignment.objects.filter(client_organization=org_a).count() == 1
        assert not ClientStaffAssignment.objects.filter(client_organization=org_b).exists()

    with organization_context(org_a.id):
        assert "accounting.journal.view" in get_permissions(staff, org_a.id)

    with organization_context(firm.id):
        from apps.access.services import revoke_client_staff_assignment
        revoke_client_staff_assignment(assignment_id=assignment.id, revoked_by=manager)

    with organization_context(org_a.id):
        assert get_permissions(staff, org_a.id) == set()


def test_assignment_api_creates_and_lists_firm_scoped_assignments(org_a, org_b):
    firm = Organization.objects.create(name="API Practice", business_type=BusinessType.ACCOUNTING_FIRM)
    owner = _member("api-owner@client.example", org_a)
    manager = _member("api-partner@firm.example", firm)
    staff = _member("api-staff@firm.example", firm)
    with organization_context(firm.id):
        create_default_roles(firm)
        RoleAssignment.objects.create(user=manager, role=Role.objects.get(name="Administrator"))
        RoleAssignment.objects.create(user=staff, role=Role.objects.get(name="Accountant"))
    _grant(org_a, firm, owner, ["accounting.journal.view"])

    manager_client = Client()
    manager_client.force_login(manager)
    created = manager_client.post(
        "/api/v1/accounting-practice/assignments/",
        data={
            "client_organization_id": str(org_a.id),
            "staff_user_id": str(staff.id),
            "permissions": ["accounting.journal.view"],
        },
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(firm.id),
    )
    assert created.status_code == 201
    assert created.json()["staff_user_id"] == str(staff.id)

    listed = manager_client.get(
        "/api/v1/accounting-practice/assignments/",
        HTTP_X_ORGANIZATION_ID=str(firm.id),
    )
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["client_organization_id"] == str(org_a.id)

    staff_client = Client()
    staff_client.force_login(staff)
    denied = staff_client.get(
        "/api/v1/accounting-practice/assignments/",
        HTTP_X_ORGANIZATION_ID=str(firm.id),
    )
    assert denied.status_code == 403

    effective = staff_client.get(
        "/api/v1/me/",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert effective.status_code == 200
    assert "accounting.journal.view" in effective.json()["permissions"]
    assert "accounting.journal.post" not in effective.json()["permissions"]

    # An unrelated tenant cannot inspect this firm's assignment list.
    cross_tenant = manager_client.get(
        "/api/v1/accounting-practice/assignments/",
        HTTP_X_ORGANIZATION_ID=str(org_b.id),
    )
    assert cross_tenant.status_code == 403


def test_practice_client_directory_only_exposes_assigned_clients_to_staff(org_a, org_b):
    firm = Organization.objects.create(name="Directory Practice", business_type=BusinessType.ACCOUNTING_FIRM)
    owner_a = _member("directory-owner-a@client.example", org_a)
    owner_b = _member("directory-owner-b@client.example", org_b)
    manager = _member("directory-partner@firm.example", firm)
    staff = _member("directory-staff@firm.example", firm)
    invite_only = _member("directory-inviter@firm.example", firm)
    with organization_context(firm.id):
        create_default_roles(firm)
        RoleAssignment.objects.create(user=manager, role=Role.objects.get(name="Administrator"))
        RoleAssignment.objects.create(user=staff, role=Role.objects.get(name="Accountant"))
        inviter_role = Role.objects.create(name="Invitation only", permissions=["access.user.invite"])
        RoleAssignment.objects.create(user=invite_only, role=inviter_role)
        for client, owner, token in (
            (org_a, owner_a, "a" * 64),
            (org_b, owner_b, "b" * 64),
        ):
            Invitation.objects.create(
                email=owner.email,
                kind=Invitation.Kind.ACCOUNTANT_CLIENT,
                token_hash=token,
                status=Invitation.Status.ACCEPTED,
                expires_at=timezone.now() + timedelta(days=5),
                accepted_by=owner,
                accepted_organization=client,
                invited_by=manager,
            )
    _grant(org_a, firm, owner_a, ["accounting.journal.view"])
    _grant(org_b, firm, owner_b, ["accounting.journal.view"])

    with organization_context(firm.id):
        assign_client_staff(
            client_organization_id=org_a.id,
            staff_user_id=staff.id,
            permissions=["accounting.journal.view"],
            assigned_by=manager,
        )

    manager_client = Client()
    manager_client.force_login(manager)
    manager_rows = manager_client.get(
        "/api/v1/accounting-practice/clients/",
        HTTP_X_ORGANIZATION_ID=str(firm.id),
    )
    assert manager_rows.status_code == 200
    assert {row["accepted_organization_id"] for row in manager_rows.json()} == {
        str(org_a.id), str(org_b.id)
    }

    staff_client = Client()
    staff_client.force_login(staff)
    staff_rows = staff_client.get(
        "/api/v1/accounting-practice/clients/",
        HTTP_X_ORGANIZATION_ID=str(firm.id),
    )
    assert staff_rows.status_code == 200
    assert [row["accepted_organization_id"] for row in staff_rows.json()] == [str(org_a.id)]

    inviter_client = Client()
    inviter_client.force_login(invite_only)
    inviter_rows = inviter_client.get(
        "/api/v1/accounting-practice/clients/",
        HTTP_X_ORGANIZATION_ID=str(firm.id),
    )
    assert inviter_rows.status_code == 200
    assert inviter_rows.json() == []


def test_accounting_firm_manager_can_manage_practice_but_only_gets_role_permissions(org_a):
    firm = Organization.objects.create(name="Manager Practice", business_type=BusinessType.ACCOUNTING_FIRM)
    owner = _member("manager-owner@client.example", org_a)
    manager = _member("practice-manager@firm.example", firm)
    staff = _member("practice-accountant@firm.example", firm)
    with organization_context(firm.id):
        create_default_roles(firm)
        manager_role = Role.objects.get(name="Manager")
        RoleAssignment.objects.create(user=manager, role=manager_role)
        RoleAssignment.objects.create(user=staff, role=Role.objects.get(name="Accountant"))
    _grant(
        org_a, firm, owner,
        ["accounting.journal.view", "accounting.journal.post", "reports.report.view"],
    )

    assert "accounting.practice.manage" in manager_role.permissions
    assert "access.role.manage" not in manager_role.permissions
    general = Organization.objects.create(
        name="General Business", business_type=BusinessType.GENERAL_BUSINESS
    )
    with organization_context(general.id):
        create_default_roles(general)
        assert "accounting.practice.manage" not in Role.objects.get(name="Manager").permissions
    with organization_context(firm.id):
        assignment = assign_client_staff(
            client_organization_id=org_a.id,
            staff_user_id=staff.id,
            permissions=["accounting.journal.view"],
            assigned_by=manager,
        )
        assert assignment.status == ClientStaffAssignment.Status.ACTIVE

    with organization_context(org_a.id):
        manager_permissions = get_permissions(manager, org_a.id)
        assert manager_permissions == {"accounting.journal.view", "reports.report.view"}
        assert "accounting.journal.post" not in manager_permissions
