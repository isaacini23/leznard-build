import pytest

from tests.test_properties import call, make_contact, make_property, register, staff_client

pytestmark = pytest.mark.django_db


def setup(client, org, name="Palm Court"):
    prop = make_property(client, org, name).json()
    unit = call(client, "post", f"/api/v1/properties/{prop['id']}/units/", org,
                {"label": "A1", "unit_type": "flat"}).json()
    return prop, unit


def test_full_lifecycle_with_contractor_and_cost():
    c, org = register()
    prop, unit = setup(c, org)
    tenant = make_contact(c, org, "Ada", "tenant")
    plumber = make_contact(c, org, "Quick Plumbers", "contractor")
    r = call(c, "post", "/api/v1/maintenance/", org, {
        "property": prop["id"], "unit": unit["id"], "reported_by": tenant["id"],
        "title": "Leaking tap", "category": "plumbing", "priority": "high",
        "estimated_cost": "15000", "assigned_to": plumber["id"],
    })
    assert r.status_code == 201, r.content
    body = r.json()
    assert body["status"] == "open" and body["reported_date"] and body["unit_label"] == "A1"
    mid = body["id"]
    started = call(c, "post", f"/api/v1/maintenance/{mid}/start/", org, {"scheduled_date": "2027-02-01"})
    assert started.json()["status"] == "in_progress" and started.json()["scheduled_date"] == "2027-02-01"
    assert call(c, "post", f"/api/v1/maintenance/{mid}/start/", org, {}).status_code == 400
    done = call(c, "post", f"/api/v1/maintenance/{mid}/complete/", org,
                {"completed_date": "2027-02-02", "actual_cost": "18000", "resolution_notes": "Replaced washer"})
    assert done.status_code == 200 and done.json()["status"] == "completed" and done.json()["actual_cost"] == "18000.00"
    assert call(c, "patch", f"/api/v1/maintenance/{mid}/", org, {"title": "x"}).status_code == 400
    assert call(c, "post", f"/api/v1/maintenance/{mid}/cancel/", org, {}).status_code == 400
    assert len(call(c, "get", "/api/v1/maintenance/?status=completed&property=" + prop["id"], org).json()) == 1
    assert call(c, "get", "/api/v1/maintenance/?active=1", org).json() == []


def test_validation_rules():
    c, org = register()
    prop, unit = setup(c, org)
    other_prop = make_property(c, org, "Other").json()
    owner = make_contact(c, org, "Chief", "property_owner")
    base = {"property": other_prop["id"], "title": "Roof"}
    assert call(c, "post", "/api/v1/maintenance/", org, {**base, "unit": unit["id"]}).status_code == 400  # unit not in property
    assert call(c, "post", "/api/v1/maintenance/", org, {**base, "assigned_to": owner["id"]}).status_code == 400  # not a contractor
    assert call(c, "post", "/api/v1/maintenance/", org, {**base, "estimated_cost": "-1"}).status_code == 400
    made = call(c, "post", "/api/v1/maintenance/", org, base).json()
    bad = call(c, "post", f"/api/v1/maintenance/{made['id']}/complete/", org, {"completed_date": "2000-01-01"})
    assert bad.status_code == 400  # before report date
    assert call(c, "post", f"/api/v1/maintenance/{made['id']}/complete/", org, {"actual_cost": "x"}).status_code == 400
    cancelled = call(c, "post", f"/api/v1/maintenance/{made['id']}/cancel/", org, {"reason": "Duplicate"})
    assert cancelled.json()["status"] == "cancelled"


def test_permissions_isolation_and_no_delete():
    c, org = register()
    prop, unit = setup(c, org)
    made = call(c, "post", "/api/v1/maintenance/", org, {"property": prop["id"], "title": "Gate"}).json()
    emp = staff_client(org, "Employee", "emp@example.com")
    assert call(emp, "get", "/api/v1/maintenance/", org).status_code == 200
    assert call(emp, "post", "/api/v1/maintenance/", org, {"property": prop["id"], "title": "x"}).status_code == 403
    officer = staff_client(org, "Property officer", "po@example.com")
    assert call(officer, "post", f"/api/v1/maintenance/{made['id']}/start/", org, {}).status_code == 200
    other, other_org = register("second@example.com", "Other Co")
    assert call(other, "get", f"/api/v1/maintenance/{made['id']}/", other_org).status_code == 404
    assert call(other, "post", "/api/v1/maintenance/", other_org, {"property": prop["id"], "title": "x"}).status_code == 400
    assert call(c, "delete", f"/api/v1/maintenance/{made['id']}/", org).status_code == 405


def completed_job(c, org, roles=("contractor", "supplier"), cost="18000", name="Palm Court"):
    prop, unit = setup(c, org, name)
    plumber = make_contact(c, org, f"Quick Plumbers {name}", *roles)
    made = call(c, "post", "/api/v1/maintenance/", org, {
        "property": prop["id"], "unit": unit["id"], "title": "Leaking tap", "assigned_to": plumber["id"]}).json()
    body = {"completed_date": "2027-02-02"}
    if cost:
        body["actual_cost"] = cost
    call(c, "post", f"/api/v1/maintenance/{made['id']}/complete/", org, body)
    return made["id"], prop


def test_billing_a_completed_job_creates_a_property_tagged_bill():
    from apps.core.tenancy import organization_context
    from apps.sales.models import PurchaseBill
    c, org = register()
    mid, prop = completed_job(c, org)
    r = call(c, "post", f"/api/v1/maintenance/{mid}/bill/", org, {"post": True})
    assert r.status_code == 200, r.content
    assert r.json()["purchase_bill"]
    with organization_context(org):
        bill = PurchaseBill.objects.get(pk=r.json()["purchase_bill"])
        assert str(bill.property_id) == prop["id"] and bill.status == "posted" and bill.total == 18000
    assert call(c, "post", f"/api/v1/maintenance/{mid}/bill/", org, {}).status_code == 400  # no double billing


def test_billing_refusals_and_permissions():
    c, org = register()
    mid, _ = completed_job(c, org, roles=("contractor",))
    assert call(c, "post", f"/api/v1/maintenance/{mid}/bill/", org, {}).status_code == 400  # needs Supplier role
    mid2, _ = completed_job(c, org, cost=None, name="P2")
    assert call(c, "post", f"/api/v1/maintenance/{mid2}/bill/", org, {}).status_code == 400  # no cost recorded
    mid3, _ = completed_job(c, org, name="P3")
    officer = staff_client(org, "Property officer", "po@example.com")
    assert call(officer, "post", f"/api/v1/maintenance/{mid3}/bill/", org, {"post": True}).status_code == 400  # can't post bills
    assert call(officer, "post", f"/api/v1/maintenance/{mid3}/bill/", org, {}).status_code == 200  # draft is fine

def test_manager_filters_assigns_changes_priority_and_records_private_history():
    c, org = register()
    prop, unit = setup(c, org)
    contractor = make_contact(c, org, "Rapid Repairs", "contractor")
    first = call(c, "post", "/api/v1/maintenance/", org, {
        "property": prop["id"], "unit": unit["id"], "title": "Broken window",
        "reported_date": "2027-01-10", "priority": "normal",
    }).json()
    second = call(c, "post", "/api/v1/maintenance/", org, {
        "property": prop["id"], "title": "Roof leak", "reported_date": "2027-02-10",
        "priority": "urgent",
    }).json()
    manager = staff_client(org, "Property officer", "maintenance-manager@example.com")

    filtered = call(manager, "get", "/api/v1/maintenance/?property=" + prop["id"] +
                    "&priority=normal&reported_from=2027-01-01&reported_to=2027-01-31", org)
    assert filtered.status_code == 200
    assert [row["id"] for row in filtered.json()] == [first["id"]]
    assert call(manager, "get", "/api/v1/maintenance/?status=not-a-status", org).status_code == 400
    assert call(manager, "get", "/api/v1/maintenance/?priority=critical", org).status_code == 400
    assert call(manager, "get", "/api/v1/maintenance/?reported_from=bad-date", org).status_code == 400
    assert call(manager, "get", "/api/v1/maintenance/?reported_from=2027-02-01&reported_to=2027-01-01", org).status_code == 400

    changed = call(manager, "patch", f"/api/v1/maintenance/{first['id']}/", org, {
        "priority": "high", "assigned_to": contractor["id"],
    })
    assert changed.status_code == 200, changed.content
    assert changed.json()["priority"] == "high"
    assert changed.json()["assigned_to"] == contractor["id"]

    note = call(manager, "post", f"/api/v1/maintenance/{first['id']}/notes/", org, {
        "note": "Internal: confirm access with the building supervisor before dispatch."
    })
    assert note.status_code == 201, note.content
    history = call(manager, "get", f"/api/v1/maintenance/{first['id']}/history/", org)
    assert history.status_code == 200
    events = history.json()
    assert any(item["event_type"] == "priority" and item["from_priority"] == "normal"
               and item["to_priority"] == "high" for item in events)
    assignment_event = next(item for item in events if item["event_type"] == "assignment")
    assert assignment_event["from_assigned_to"] is None
    assert assignment_event["to_assigned_to"] == contractor["id"]
    assert any(item["event_type"] == "note" and "Internal:" in item["note"] for item in events)
    assert call(manager, "get", f"/api/v1/maintenance/{second['id']}/history/", org).json() == []


def test_manager_status_history_permissions_and_cross_organization_isolation():
    c, org = register()
    prop, _ = setup(c, org)
    request = call(c, "post", "/api/v1/maintenance/", org, {
        "property": prop["id"], "title": "Faulty wiring",
    }).json()
    officer = staff_client(org, "Property officer", "officer-maint@example.com")
    started = call(officer, "post", f"/api/v1/maintenance/{request['id']}/start/", org, {})
    assert started.status_code == 200
    history = call(officer, "get", f"/api/v1/maintenance/{request['id']}/history/", org)
    assert history.status_code == 200
    assert any(item["event_type"] == "status" and item["from_status"] == "open"
               and item["to_status"] == "in_progress" for item in history.json())

    employee = staff_client(org, "Employee", "employee-maint@example.com")
    assert call(employee, "get", f"/api/v1/maintenance/{request['id']}/history/", org).status_code == 403
    assert call(employee, "post", f"/api/v1/maintenance/{request['id']}/notes/", org,
                {"note": "Not permitted"}).status_code == 403
    other, other_org = register("other-maint@example.com", "Other Maintenance Co")
    assert call(other, "get", f"/api/v1/maintenance/{request['id']}/history/", other_org).status_code == 404
    assert call(other, "post", f"/api/v1/maintenance/{request['id']}/notes/", other_org,
                {"note": "Cross-tenant"}).status_code == 404


def test_renter_portal_never_exposes_management_notes_or_history():
    from tests.test_tenant_space import portal_setup

    landlord, org, unit, tenant, tenancy, charge, renter, token = portal_setup()
    request = renter.post("/api/v1/portal/maintenance/", {
        "unit": unit["id"], "title": "Water pressure issue",
    }, content_type="application/json")
    assert request.status_code == 201, request.content
    manager = staff_client(org, "Property officer", "portal-maint-manager@example.com")
    note = call(manager, "post", f"/api/v1/maintenance/{request.json()['id']}/notes/", org,
                {"note": "Private vendor negotiation details."})
    assert note.status_code == 201
    cancelled = call(manager, "post", f"/api/v1/maintenance/{request.json()['id']}/cancel/", org,
                     {"reason": "Confidential settlement details"})
    assert cancelled.status_code == 200
    assert call(renter, "get", f"/api/v1/maintenance/{request.json()['id']}/history/", org).status_code in (401, 403)
    assert call(renter, "post", f"/api/v1/maintenance/{request.json()['id']}/notes/", org,
                {"note": "Renter must not write internal notes"}).status_code in (401, 403)
    renter_view = renter.get("/api/v1/portal/maintenance/")
    assert renter_view.status_code == 200
    renter_payload = renter_view.json()[0]
    assert "activities" not in renter_payload
    assert "internal_notes" not in renter_payload
    assert "Private vendor negotiation details." not in renter_view.content.decode()
    assert "Confidential settlement details" not in renter_view.content.decode()

