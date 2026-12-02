import pytest
from django.test import Client

from apps.access.models import Role, RoleAssignment
from apps.core.tenancy import organization_context
from apps.organizations.models import Membership, Organization
from apps.accounts.models import User
from tests.test_properties import call, register, staff_client

pytestmark = pytest.mark.django_db


def test_owner_can_read_and_update_active_organization_profile():
    client, organization_id = register()
    current = call(client, "get", "/api/v1/organizations/current/", organization_id)
    assert current.status_code == 200
    assert current.json()["name"] == "Acme Homes"
    assert current.json()["country"] == "NG"
    assert current.json()["base_currency"] == "NGN"

    updated = call(
        client,
        "patch",
        "/api/v1/organizations/current/",
        organization_id,
        {
            "name": "Acme Property & Construction",
            "legal_name": "Acme Group Limited",
            "country": "ng",
            "base_currency": "usd",
            "fiscal_year_start_month": 4,
        },
    )
    assert updated.status_code == 200, updated.content
    assert updated.json()["name"] == "Acme Property & Construction"
    assert updated.json()["legal_name"] == "Acme Group Limited"
    assert updated.json()["country"] == "NG"
    assert updated.json()["base_currency"] == "USD"
    assert updated.json()["fiscal_year_start_month"] == 4


def test_organization_profile_rejects_invalid_currency_country_and_fiscal_month():
    client, organization_id = register()
    for payload in (
        {"country": "NGA"},
        {"base_currency": "NAIRA"},
        {"fiscal_year_start_month": 13},
    ):
        response = call(
            client, "patch", "/api/v1/organizations/current/", organization_id, payload
        )
        assert response.status_code == 400, response.content


def test_admin_can_list_members_change_role_suspend_and_reactivate():
    owner, organization_id = register()
    employee = staff_client(organization_id, "Employee", "member@example.com")
    employee_user = User.objects.get(email="member@example.com")
    membership = Membership.objects.get(user=employee_user, organization_id=organization_id)

    listed = call(owner, "get", "/api/v1/organization-members/", organization_id)
    assert listed.status_code == 200
    member = next(row for row in listed.json() if row["id"] == str(membership.id))
    assert member["email"] == "member@example.com"
    assert member["role_name"] == "Employee"
    roles = call(owner, "get", "/api/v1/roles/", organization_id).json()
    property_officer = next(row for row in roles if row["name"] == "Property officer")

    changed = call(
        owner,
        "patch",
        f"/api/v1/organization-members/{membership.id}/",
        organization_id,
        {"role_id": property_officer["id"]},
    )
    assert changed.status_code == 200, changed.content
    assert changed.json()["role_name"] == "Property officer"

    suspended = call(
        owner,
        "patch",
        f"/api/v1/organization-members/{membership.id}/",
        organization_id,
        {"status": "suspended"},
    )
    assert suspended.status_code == 200, suspended.content
    assert suspended.json()["status"] == "suspended"
    assert call(employee, "get", "/api/v1/me/", organization_id).status_code == 403

    reactivated = call(
        owner,
        "patch",
        f"/api/v1/organization-members/{membership.id}/",
        organization_id,
        {"status": "active"},
    )
    assert reactivated.status_code == 200, reactivated.content
    assert reactivated.json()["status"] == "active"
    assert call(employee, "get", "/api/v1/me/", organization_id).status_code == 200


def test_member_admin_cannot_suspend_the_organizations_last_administrator():
    owner, organization_id = register()
    member = User.objects.create_user(email="member-admin@example.com", password="Str0ng-pass-123")
    Membership.objects.create(user=member, organization_id=organization_id)
    with organization_context(organization_id):
        limited_admin_role = Role.objects.create(
            name="Member Administrator",
            description="Can manage organization members",
            permissions=["access.role.manage"],
        )
        RoleAssignment.objects.create(user=member, role=limited_admin_role)

    member_client = Client()
    member_client.force_login(member)
    owner_membership = Membership.objects.get(user__email="owner@example.com", organization_id=organization_id)
    response = call(
        member_client,
        "patch",
        f"/api/v1/organization-members/{owner_membership.id}/",
        organization_id,
        {"status": "suspended"},
    )
    assert response.status_code == 400
    assert "at least one active administrator" in response.json()["detail"]


def test_member_endpoints_enforce_role_permissions_and_tenant_boundaries():
    owner_a, organization_a = register("a@example.com", "Company A")
    owner_b, organization_b = register("b@example.com", "Company B")
    employee = staff_client(organization_a, "Employee", "employee-a@example.com")
    foreign_membership = Membership.objects.get(
        user__email="b@example.com", organization_id=organization_b
    )

    assert call(employee, "get", "/api/v1/organization-members/", organization_a).status_code == 403
    assert call(employee, "get", "/api/v1/organizations/current/", organization_a).status_code == 403
    hidden = call(
        owner_a,
        "patch",
        f"/api/v1/organization-members/{foreign_membership.id}/",
        organization_a,
        {"status": "suspended"},
    )
    assert hidden.status_code == 404
    assert call(owner_a, "get", "/api/v1/organizations/current/", organization_b).status_code == 403


def test_member_manager_cannot_assign_a_role_with_more_permissions_than_their_own():
    owner, organization_id = register()
    manager = User.objects.create_user(email="member-manager@example.com", password="Str0ng-pass-123")
    Membership.objects.create(user=manager, organization_id=organization_id)
    with organization_context(organization_id):
        limited_role = Role.objects.create(
            name="Limited Member Manager",
            permissions=["access.role.manage"],
        )
        RoleAssignment.objects.create(user=manager, role=limited_role)

    manager_client = Client()
    manager_client.force_login(manager)
    employee_client = staff_client(organization_id, "Employee", "target@example.com")
    target = User.objects.get(email="target@example.com")
    membership = Membership.objects.get(user=target, organization_id=organization_id)
    admin_role = call(owner, "get", "/api/v1/roles/", organization_id).json()
    administrator = next(row for row in admin_role if row["name"] == "Administrator")

    response = call(
        manager_client,
        "patch",
        f"/api/v1/organization-members/{membership.id}/",
        organization_id,
        {"role_id": administrator["id"]},
    )
    assert response.status_code == 403, response.content


def test_member_cannot_suspend_their_own_membership():
    owner, organization_id = register()
    membership = Membership.objects.get(user__email="owner@example.com", organization_id=organization_id)
    response = call(
        owner,
        "patch",
        f"/api/v1/organization-members/{membership.id}/",
        organization_id,
        {"status": "suspended"},
    )
    assert response.status_code == 400
