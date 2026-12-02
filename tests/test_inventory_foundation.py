from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from apps.access.models import Role, RoleAssignment
from apps.core.tenancy import organization_context
from apps.inventory.models import (
    InventoryItem, MaterialCategory, Store, StoreLocation, StoreUserAccess,
    UnitConversion, UnitOfMeasure,
)
from apps.organizations.models import Membership


def assign_permissions(user, organization, permissions):
    with organization_context(organization.id):
        role = Role.objects.create(name="Inventory test role", permissions=permissions)
        RoleAssignment.objects.create(user=user, role=role)


def make_unit(organization, code, dimension):
    with organization_context(organization.id):
        return UnitOfMeasure.objects.create(code=code, name=code.title(), dimension=dimension)


@pytest.mark.django_db
def test_catalogue_creation_and_organisation_scoped_uniqueness(org_a, org_b):
    with organization_context(org_a.id):
        category = MaterialCategory.objects.create(name="Cement", code="cem")
        unit = UnitOfMeasure.objects.create(code="bag", name="Bag", dimension="count")
        item = InventoryItem.objects.create(
            sku="cem-001", name="Portland cement", category=category, base_unit=unit
        )
        assert item.sku == "CEM-001"
        with pytest.raises(ValidationError):
            MaterialCategory.objects.create(name="Cement", code="CEM-2")
        with pytest.raises(ValidationError):
            InventoryItem.objects.create(sku="CEM-001", name="Duplicate", base_unit=unit)
    with organization_context(org_b.id):
        category_b = MaterialCategory.objects.create(name="Cement", code="CEM")
        unit_b = UnitOfMeasure.objects.create(code="BAG", name="Bag", dimension="count")
        item_b = InventoryItem.objects.create(
            sku="CEM-001", name="Portland cement", category=category_b, base_unit=unit_b
        )
        assert item_b.organization_id == org_b.id


@pytest.mark.django_db
def test_category_hierarchy_rejects_cross_organisation_parent(org_a, org_b):
    with organization_context(org_b.id):
        parent = MaterialCategory.objects.create(name="Building", code="BLD")
    with organization_context(org_a.id):
        with pytest.raises(ValidationError):
            MaterialCategory.objects.create(name="Cement", code="CEM", parent=parent)


@pytest.mark.django_db
def test_unit_conversion_requires_positive_factor_and_matching_dimension(org_a):
    mass_kg = make_unit(org_a, "kg", "mass")
    mass_tonne = make_unit(org_a, "t", "mass")
    length_m = make_unit(org_a, "m", "length")
    with organization_context(org_a.id):
        conversion = UnitConversion.objects.create(
            from_unit=mass_kg, to_unit=mass_tonne, factor="0.001"
        )
        assert conversion.factor == Decimal("0.001")
        with pytest.raises(ValidationError):
            UnitConversion.objects.create(from_unit=mass_kg, to_unit=length_m, factor="1")
        with pytest.raises(ValidationError):
            UnitConversion.objects.create(from_unit=mass_kg, to_unit=mass_tonne, factor="0")
        with pytest.raises(ValidationError):
            UnitConversion.objects.create(from_unit=mass_tonne, to_unit=mass_kg, factor="1000")


@pytest.mark.django_db
def test_store_and_location_creation_and_org_scoped_codes(org_a, org_b):
    with organization_context(org_a.id):
        store = Store.objects.create(code="main", name="Central Warehouse")
        location = StoreLocation.objects.create(store=store, code="rack-01", name="Rack 01")
        assert location.store_id == store.id
        with pytest.raises(ValidationError):
            Store.objects.create(code="MAIN", name="Duplicate store")
    with organization_context(org_b.id):
        other = Store.objects.create(code="MAIN", name="Other Warehouse")
        assert other.organization_id == org_b.id


@pytest.mark.django_db
def test_store_access_requires_active_membership_and_same_organisation(user_a, org_a, org_b):
    user_b = type(user_a).objects.create_user(email="b@example.com", password="pass12345!")
    Membership.objects.create(user=user_b, organization=org_b, status=Membership.Status.ACTIVE)
    with organization_context(org_a.id):
        store = Store.objects.create(code="CENTRAL", name="Central")
        access = StoreUserAccess.objects.create(store=store, user=user_a, can_view=True)
        assert access.can_view
        with pytest.raises(ValidationError):
            StoreUserAccess.objects.create(store=store, user=user_b, can_view=True)
        with pytest.raises(ValidationError):
            StoreUserAccess.objects.create(
                store=store, user=user_a, can_view=False, can_manage_locations=True
            )


@pytest.mark.django_db
def test_item_rejects_cross_organisation_unit(org_a, org_b):
    unit_b = make_unit(org_b, "kg", "mass")
    with organization_context(org_a.id):
        with pytest.raises(ValidationError):
            InventoryItem.objects.create(sku="STEEL", name="Steel", base_unit=unit_b)


@pytest.mark.django_db
def test_api_requires_permissions_and_keeps_catalogue_tenant_scoped(client, user_a, org_a, org_b):
    with organization_context(org_a.id):
        MaterialCategory.objects.create(name="Alpha category", code="ALPHA")
    with organization_context(org_b.id):
        MaterialCategory.objects.create(name="Beta category", code="BETA")
    client.force_login(user_a)
    url = "/api/v1/inventory/categories/"
    assert client.get(url, HTTP_X_ORGANIZATION_ID=str(org_a.id)).status_code == 403
    assign_permissions(user_a, org_a, ["inventory.category.view"])
    response = client.get(url, HTTP_X_ORGANIZATION_ID=str(org_a.id))
    assert response.status_code == 200
    assert [row["code"] for row in response.json()["results"]] == ["ALPHA"]
    denied = client.post(
        url, data='{"name":"Forbidden","code":"NO"}', content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert denied.status_code == 403


@pytest.mark.django_db
def test_store_detail_requires_store_assignment_in_addition_to_org_permission(client, user_a, org_a):
    with organization_context(org_a.id):
        store = Store.objects.create(code="CENTRAL", name="Central")
    assign_permissions(user_a, org_a, ["inventory.store.view"])
    client.force_login(user_a)
    url = f"/api/v1/inventory/stores/{store.id}/"
    assert client.get(url, HTTP_X_ORGANIZATION_ID=str(org_a.id)).status_code == 404
    with organization_context(org_a.id):
        StoreUserAccess.objects.create(store=store, user=user_a, can_view=True)
    assert client.get(url, HTTP_X_ORGANIZATION_ID=str(org_a.id)).status_code == 200


@pytest.mark.django_db
def test_store_access_api_requires_manager_permission(client, user_a, org_a):
    with organization_context(org_a.id):
        store = Store.objects.create(code="CENTRAL", name="Central")
    assign_permissions(user_a, org_a, ["inventory.store.view"])
    client.force_login(user_a)
    response = client.post(
        f"/api/v1/inventory/stores/{store.id}/access/",
        data={"user": str(user_a.id), "can_view": True},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert response.status_code == 403


@pytest.mark.django_db
def test_postgresql_rls_includes_inventory_tenant_models(db):
    from django.db import connection
    from apps.core.rls import tenant_tables

    if connection.vendor == "postgresql":
        assert "inventory_materialcategory" in tenant_tables()
        assert "inventory_inventoryitem" in tenant_tables()
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = %s",
                ["inventory_inventoryitem"],
            )
            assert cursor.fetchone() == (True, True)
