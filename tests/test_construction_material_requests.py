from decimal import Decimal

import pytest

from apps.accounts.models import User
from apps.construction.material_models import (
    ProjectSiteStore, SiteMaterialFulfilment, SiteMaterialRequest,
    SiteMaterialReturn,
)
from apps.construction.models import BillItem
from apps.core.tenancy import organization_context
from apps.inventory.models import InventoryItem, StockMovement, Store, StoreUserAccess, UnitOfMeasure
from apps.inventory.stock_services import (
    create_stock_movement, post_stock_movement, stock_balance,
)
from apps.organizations.models import Organization
from tests.test_properties import call, make_contact, register, staff_client


pytestmark = pytest.mark.django_db


def _construction_material_fixture(email="materials-owner@example.com"):
    client, org_id = register(email, "Materials Works")
    customer = make_contact(client, org_id, "Materials Client", "customer")
    project_response = call(client, "post", "/api/v1/projects/", org_id, {
        "code": "MAT-P-01", "name": "Materials Project", "client": customer["id"],
        "contract_value": "1000000",
    })
    assert project_response.status_code == 201, project_response.content
    project = project_response.json()
    site_response = call(client, "post", f"/api/v1/projects/{project['id']}/sites/", org_id, {
        "site_code": "NORTH", "name": "North Site", "site_type": "road",
    })
    assert site_response.status_code == 201, site_response.content
    site = site_response.json()
    org = Organization.objects.get(pk=org_id)
    owner = User.objects.get(email=email)
    with organization_context(org_id):
        unit = UnitOfMeasure.objects.create(code="BAG", name="Bag", dimension="count")
        item = InventoryItem.objects.create(sku="CEMENT-01", name="Cement", base_unit=unit)
        store = Store.objects.create(
            code="NORTH-STORE", name="North Site Store",
            store_type=Store.StoreType.PROJECT_SITE,
        )
        boq = BillItem.objects.create(
            project_id=project["id"], item_no="M-01", description="Cement for concrete",
            unit="bag", quantity=Decimal("100"), rate=Decimal("12000"),
        )
        assignment = ProjectSiteStore.objects.create(
            site_id=site["id"], store=store, is_default=True,
        )
        receipt = create_stock_movement(
            org, movement_type="receipt", movement_date="2026-12-02",
            created_by=owner, idempotency_key="materials-opening-receipt",
            lines=[{"item": item, "quantity": Decimal("30"), "to_store": store}],
        )
        post_stock_movement(receipt, posted_by=owner)
    return client, org_id, owner, project, site, item, store, boq, assignment


def _create_request(client, org_id, site, item, store, boq, quantity="8"):
    response = call(
        client, "post", f"/api/v1/project-sites/{site['id']}/material-requests/", org_id,
        {
            "store": str(store.pk),
            "request_date": "2026-12-02",
            "required_date": "2026-12-04",
            "notes": "North site concrete work",
            "lines": [{
                "item": str(item.pk), "boq_item": str(boq.pk),
                "requested_quantity": quantity,
            }],
        },
    )
    assert response.status_code == 201, response.content
    return response.json()


def test_site_material_request_fulfilment_return_and_idempotency():
    client, org_id, owner, project, site, item, store, boq, assignment = _construction_material_fixture()
    linked = call(client, "get", f"/api/v1/project-sites/{site['id']}/stores/", org_id)
    assert linked.status_code == 200
    assert len(linked.json()) == 1
    assert linked.json()[0]["store"] == str(store.pk)

    request = _create_request(client, org_id, site, item, store, boq)
    line_id = request["lines"][0]["id"]
    assert request["status"] == "draft"
    assert request["lines"][0]["outstanding_quantity"] == "8.000000"

    submitted = call(client, "post", f"/api/v1/material-requests/{request['id']}/submit/", org_id, {})
    assert submitted.status_code == 200, submitted.content
    approved = call(client, "post", f"/api/v1/material-requests/{request['id']}/approve/", org_id, {
        "lines": [{"id": line_id, "approved_quantity": "6"}],
        "notes": "Approved for current work programme",
    })
    assert approved.status_code == 200, approved.content
    assert approved.json()["status"] == "approved"

    fulfil_payload = {
        "idempotency_key": "north-req-01-issue-01",
        "fulfilment_date": "2026-12-02",
        "reference": "NORTH-ISSUE-01",
        "lines": [{"request_line": line_id, "quantity": "4"}],
    }
    first = call(client, "post", f"/api/v1/material-requests/{request['id']}/fulfil/", org_id, fulfil_payload)
    assert first.status_code == 201, first.content
    repeated = call(client, "post", f"/api/v1/material-requests/{request['id']}/fulfil/", org_id, fulfil_payload)
    assert repeated.status_code == 201, repeated.content
    assert repeated.json()["id"] == first.json()["id"]

    second = call(client, "post", f"/api/v1/material-requests/{request['id']}/fulfil/", org_id, {
        "idempotency_key": "north-req-01-issue-02",
        "lines": [{"request_line": line_id, "quantity": "2"}],
    })
    assert second.status_code == 201, second.content

    returned_payload = {
        "idempotency_key": "north-req-01-return-01",
        "return_date": "2026-12-02",
        "reference": "NORTH-RETURN-01",
        "lines": [{"request_line": line_id, "quantity": "1"}],
    }
    returned = call(client, "post", f"/api/v1/material-requests/{request['id']}/returns/", org_id, returned_payload)
    assert returned.status_code == 201, returned.content
    repeated_return = call(client, "post", f"/api/v1/material-requests/{request['id']}/returns/", org_id, returned_payload)
    assert repeated_return.status_code == 201
    assert repeated_return.json()["id"] == returned.json()["id"]

    fulfilment_history = call(
        client, "get", f"/api/v1/material-requests/{request['id']}/fulfil/", org_id
    )
    return_history = call(
        client, "get", f"/api/v1/material-requests/{request['id']}/returns/", org_id
    )
    assert fulfilment_history.status_code == 200
    assert len(fulfilment_history.json()) == 2
    assert return_history.status_code == 200
    assert len(return_history.json()) == 1

    detail = call(client, "get", f"/api/v1/material-requests/{request['id']}/", org_id)
    assert detail.status_code == 200
    line = detail.json()["lines"][0]
    assert line["requested_quantity"] == "8.000000"
    assert line["approved_quantity"] == "6.000000"
    assert line["issued_quantity"] == "6.000000"
    assert line["returned_quantity"] == "1.000000"
    assert line["outstanding_quantity"] == "2.000000"
    assert line["net_issued_quantity"] == "5.000000"
    assert detail.json()["status"] == "fulfilled"

    with organization_context(org_id):
        assert stock_balance(item, store) == Decimal("25.000000")
        assert SiteMaterialFulfilment.objects.filter(request_id=request["id"]).count() == 2
        assert SiteMaterialReturn.objects.filter(request_id=request["id"]).count() == 1


def test_material_fulfilment_cannot_exceed_approved_quantity_or_available_stock():
    client, org_id, owner, project, site, item, store, boq, assignment = _construction_material_fixture(
        "materials-limits@example.com"
    )
    request = _create_request(client, org_id, site, item, store, boq, "5")
    line_id = request["lines"][0]["id"]
    call(client, "post", f"/api/v1/material-requests/{request['id']}/submit/", org_id, {})
    approved = call(client, "post", f"/api/v1/material-requests/{request['id']}/approve/", org_id, {})
    assert approved.status_code == 200, approved.content

    first = call(client, "post", f"/api/v1/material-requests/{request['id']}/fulfil/", org_id, {
        "idempotency_key": "limit-issue-01",
        "lines": [{"request_line": line_id, "quantity": "5"}],
    })
    assert first.status_code == 201, first.content
    excess = call(client, "post", f"/api/v1/material-requests/{request['id']}/fulfil/", org_id, {
        "idempotency_key": "limit-issue-02",
        "lines": [{"request_line": line_id, "quantity": "0.1"}],
    })
    assert excess.status_code == 400

    # A second request cannot issue more than the physical balance left in the store.
    second_request = _create_request(client, org_id, site, item, store, boq, "30")
    call(client, "post", f"/api/v1/material-requests/{second_request['id']}/submit/", org_id, {})
    call(client, "post", f"/api/v1/material-requests/{second_request['id']}/approve/", org_id, {})
    insufficient = call(client, "post", f"/api/v1/material-requests/{second_request['id']}/fulfil/", org_id, {
        "idempotency_key": "limit-insufficient-stock",
        "lines": [{"request_line": second_request["lines"][0]["id"], "quantity": "30"}],
    })
    assert insufficient.status_code == 400
    with organization_context(org_id):
        assert SiteMaterialFulfilment.objects.filter(request_id=second_request["id"]).count() == 0
        assert not StockMovement.objects.filter(idempotency_key="mat-fulfil:limit-insufficient-stock").exists()
        assert stock_balance(item, store) == Decimal("25.000000")


def test_material_returns_cannot_exceed_net_issued_quantity():
    client, org_id, owner, project, site, item, store, boq, assignment = _construction_material_fixture(
        "materials-return-limit@example.com"
    )
    request = _create_request(client, org_id, site, item, store, boq, "5")
    line_id = request["lines"][0]["id"]
    call(client, "post", f"/api/v1/material-requests/{request['id']}/submit/", org_id, {})
    call(client, "post", f"/api/v1/material-requests/{request['id']}/approve/", org_id, {})
    issued = call(client, "post", f"/api/v1/material-requests/{request['id']}/fulfil/", org_id, {
        "idempotency_key": "return-limit-issue",
        "lines": [{"request_line": line_id, "quantity": "3"}],
    })
    assert issued.status_code == 201, issued.content
    excess = call(client, "post", f"/api/v1/material-requests/{request['id']}/returns/", org_id, {
        "idempotency_key": "return-limit-excess",
        "lines": [{"request_line": line_id, "quantity": "4"}],
    })
    assert excess.status_code == 400


def test_material_request_rejects_boq_item_from_another_project():
    client, org_id, owner, project, site, item, store, boq, assignment = _construction_material_fixture(
        "materials-wrong-boq@example.com"
    )
    other_customer = make_contact(client, org_id, "Other Client", "customer")
    other_project = call(client, "post", "/api/v1/projects/", org_id, {
        "code": "MAT-P-02", "name": "Other Project", "client": other_customer["id"],
        "contract_value": "100000",
    }).json()
    with organization_context(org_id):
        other_boq = BillItem.objects.create(
            project_id=other_project["id"], item_no="OTHER-01",
            description="Unrelated item", unit="m3", quantity=Decimal("10"), rate=Decimal("50"),
        )
    invalid = call(client, "post", f"/api/v1/project-sites/{site['id']}/material-requests/", org_id, {
        "store": str(store.pk),
        "lines": [{
            "item": str(item.pk), "boq_item": str(other_boq.pk),
            "requested_quantity": "1",
        }],
    })
    assert invalid.status_code == 404


def test_material_request_and_store_links_are_organisation_scoped():
    client_a, org_a, owner_a, project_a, site_a, item_a, store_a, boq_a, assignment_a = _construction_material_fixture(
        "materials-tenant-a@example.com"
    )
    client_b, org_b, owner_b, project_b, site_b, item_b, store_b, boq_b, assignment_b = _construction_material_fixture(
        "materials-tenant-b@example.com"
    )
    request = _create_request(client_a, org_a, site_a, item_a, store_a, boq_a)
    assert call(client_b, "get", f"/api/v1/material-requests/{request['id']}/", org_b).status_code == 404
    cross_link = call(client_b, "post", f"/api/v1/project-sites/{site_b['id']}/stores/", org_b, {
        "store": str(store_a.pk), "is_default": True,
    })
    assert cross_link.status_code == 404


def test_site_manager_and_store_keeper_permissions_are_site_and_store_scoped():
    from apps.access.services import has_permission

    owner_client, org_id, owner, project, site, item, store, boq, assignment = _construction_material_fixture(
        "materials-roles@example.com"
    )
    site_manager_client = staff_client(org_id, "Site Manager", "materials-site-manager@example.com")
    store_keeper_client = staff_client(org_id, "Store Keeper", "materials-store-keeper@example.com")
    site_manager = User.objects.get(email="materials-site-manager@example.com")
    store_keeper = User.objects.get(email="materials-store-keeper@example.com")

    assigned = call(owner_client, "patch", f"/api/v1/project-sites/{site['id']}/", org_id, {
        "site_manager": str(site_manager.pk),
    })
    assert assigned.status_code == 200, assigned.content
    with organization_context(org_id):
        StoreUserAccess.objects.create(store=store, user=store_keeper, can_view=True)

    my_sites = call(site_manager_client, "get", "/api/v1/sites/", org_id)
    assert my_sites.status_code == 200, my_sites.content
    assert [row["id"] for row in my_sites.json()] == [site["id"]]
    with organization_context(org_id):
        assert has_permission(site_manager, "construction.material_request.create", organization_id=org_id)
        assert has_permission(site_manager, "construction.material_return.create", organization_id=org_id)
        assert has_permission(store_keeper, "construction.material_request.fulfil", organization_id=org_id)
        assert has_permission(store_keeper, "inventory.stock.movement.manage", organization_id=org_id)
        assert not has_permission(site_manager, "accounting.journal.post", organization_id=org_id)
        assert not has_permission(store_keeper, "accounting.journal.post", organization_id=org_id)
        assert not has_permission(site_manager, "construction.material_request.approve", organization_id=org_id)
        assert not has_permission(store_keeper, "construction.material_request.approve", organization_id=org_id)

    request = _create_request(site_manager_client, org_id, site, item, store, boq, "6")
    submitted = call(
        site_manager_client, "post",
        f"/api/v1/material-requests/{request['id']}/submit/", org_id, {},
    )
    assert submitted.status_code == 200, submitted.content
    denied_approval = call(
        site_manager_client, "post",
        f"/api/v1/material-requests/{request['id']}/approve/", org_id, {},
    )
    assert denied_approval.status_code == 403

    approved = call(
        owner_client, "post",
        f"/api/v1/material-requests/{request['id']}/approve/", org_id, {},
    )
    assert approved.status_code == 200, approved.content
    queue = call(store_keeper_client, "get", "/api/v1/material-requests/", org_id)
    assert queue.status_code == 200, queue.content
    assert [row["id"] for row in queue.json()] == [request["id"]]

    fulfilled = call(store_keeper_client, "post", f"/api/v1/material-requests/{request['id']}/fulfil/", org_id, {
        "idempotency_key": "storekeeper-issue-01",
        "lines": [{"request_line": request["lines"][0]["id"], "quantity": "4"}],
    })
    assert fulfilled.status_code == 201, fulfilled.content

    returned = call(store_keeper_client, "post", f"/api/v1/material-requests/{request['id']}/returns/", org_id, {
        "idempotency_key": "storekeeper-return-01",
        "lines": [{"request_line": request["lines"][0]["id"], "quantity": "1"}],
    })
    assert returned.status_code == 201, returned.content

    hidden = call(site_manager_client, "get", "/api/v1/material-requests/", org_id)
    assert hidden.status_code == 403

    other_site_response = call(owner_client, "post", f"/api/v1/projects/{project['id']}/sites/", org_id, {
        "site_code": "SOUTH", "name": "South Site", "site_type": "road",
    })
    assert other_site_response.status_code == 201, other_site_response.content
    other_site = other_site_response.json()
    assert call(
        site_manager_client, "get",
        f"/api/v1/project-sites/{other_site['id']}/material-requests/", org_id,
    ).status_code == 404
    scoped_sites = call(site_manager_client, "get", "/api/v1/sites/", org_id)
    assert [row["id"] for row in scoped_sites.json()] == [site["id"]]
    assert len(call(owner_client, "get", "/api/v1/sites/", org_id).json()) == 2
    assert call(store_keeper_client, "get", "/api/v1/sites/", org_id).status_code == 403

    with organization_context(org_id):
        other_store = Store.objects.create(
            code="SOUTH-STORE", name="South Site Store",
            store_type=Store.StoreType.PROJECT_SITE,
        )
        ProjectSiteStore.objects.create(site_id=other_site["id"], store=other_store, is_default=True)
    other_request = _create_request(owner_client, org_id, other_site, item, other_store, boq, "2")
    call(owner_client, "post", f"/api/v1/material-requests/{other_request['id']}/submit/", org_id, {})
    call(owner_client, "post", f"/api/v1/material-requests/{other_request['id']}/approve/", org_id, {})
    queue_after_other_site = call(store_keeper_client, "get", "/api/v1/material-requests/", org_id)
    assert [row["id"] for row in queue_after_other_site.json()] == [request["id"]]
    denied_other_store = call(
        store_keeper_client, "post",
        f"/api/v1/material-requests/{other_request['id']}/fulfil/", org_id, {
            "idempotency_key": "storekeeper-wrong-store",
            "lines": [{"request_line": other_request["lines"][0]["id"], "quantity": "1"}],
        },
    )
    assert denied_other_store.status_code == 404


def test_submitted_material_request_can_be_rejected_with_audit_and_cannot_be_issued():
    client, org_id, owner, project, site, item, store, boq, assignment = _construction_material_fixture(
        "materials-reject@example.com"
    )
    request = _create_request(client, org_id, site, item, store, boq, "3")
    submitted = call(client, "post", f"/api/v1/material-requests/{request['id']}/submit/", org_id, {})
    assert submitted.status_code == 200, submitted.content
    rejected = call(client, "post", f"/api/v1/material-requests/{request['id']}/reject/", org_id, {
        "reason": "The site programme has changed; resubmit with revised quantities.",
    })
    assert rejected.status_code == 200, rejected.content
    assert rejected.json()["status"] == "rejected"
    assert rejected.json()["submitted_by"] is not None
    assert rejected.json()["submitted_at"] is not None
    assert rejected.json()["rejected_by"] is not None
    assert rejected.json()["rejected_at"] is not None
    blocked = call(client, "post", f"/api/v1/material-requests/{request['id']}/fulfil/", org_id, {
        "idempotency_key": "rejected-request-issue",
        "lines": [{"request_line": request["lines"][0]["id"], "quantity": "1"}],
    })
    assert blocked.status_code == 400


def test_draft_material_request_can_be_edited_but_submitted_request_is_locked():
    client, org_id, owner, project, site, item, store, boq, assignment = _construction_material_fixture(
        "materials-edit@example.com"
    )
    request = _create_request(client, org_id, site, item, store, boq, "8")
    line_id = request["lines"][0]["id"]
    updated = call(client, "patch", f"/api/v1/material-requests/{request['id']}/", org_id, {
        "notes": "Updated north site requirement",
        "required_date": "2026-12-05",
        "lines": [{
            "item": str(item.pk), "boq_item": str(boq.pk),
            "requested_quantity": "10",
        }],
    })
    assert updated.status_code == 200, updated.content
    assert updated.json()["notes"] == "Updated north site requirement"
    assert updated.json()["required_date"] == "2026-12-05"
    assert updated.json()["lines"][0]["requested_quantity"] == "10.000000"
    assert updated.json()["lines"][0]["id"] != line_id

    submitted = call(client, "post", f"/api/v1/material-requests/{request['id']}/submit/", org_id, {})
    assert submitted.status_code == 200, submitted.content
    blocked = call(client, "patch", f"/api/v1/material-requests/{request['id']}/", org_id, {
        "notes": "Attempted post-submission edit",
    })
    assert blocked.status_code == 400
