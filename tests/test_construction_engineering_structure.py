import pytest

from tests.test_properties import call, make_contact, register, staff_client


pytestmark = pytest.mark.django_db


def _project(client, org, code, name="Engineering project"):
    customer = make_contact(client, org, f"{name} client", "customer")
    response = call(client, "post", "/api/v1/projects/", org, {
        "code": code, "name": name, "client": customer["id"], "contract_value": "1000000",
    })
    assert response.status_code == 201, response.content
    return response.json()


def _site(client, org, project, code="SITE"):
    response = call(client, "post", f"/api/v1/projects/{project['id']}/sites/", org, {
        "site_code": code, "name": "Engineering site", "site_type": "road",
    })
    assert response.status_code == 201, response.content
    return response.json()


def test_building_project_can_use_wbs_packages_units_and_boq_without_road_alignment():
    client, org = register()
    project = _project(client, org, "BLD-001", "Building")
    root = call(client, "post", f"/api/v1/projects/{project['id']}/wbs/", org, {
        "code": "1", "name": "Substructure",
    })
    assert root.status_code == 201, root.content
    child = call(client, "post", f"/api/v1/projects/{project['id']}/wbs/", org, {
        "parent": root.json()["id"], "code": "1.1", "name": "Excavation",
    })
    assert child.status_code == 201, child.content
    package = call(client, "post", f"/api/v1/projects/{project['id']}/work-packages/", org, {
        "wbs_item": child.json()["id"], "code": "WP-EXC", "name": "Foundation excavation",
    })
    assert package.status_code == 201, package.content
    unit = call(client, "post", "/api/v1/units-of-measure/", org, {
        "code": "M3", "name": "Cubic metre", "dimension": "volume", "decimal_places": 3,
    })
    assert unit.status_code == 201, unit.content
    boq = call(client, "post", f"/api/v1/projects/{project['id']}/boq/", org, {
        "item_no": "1.01", "description": "Excavate foundation", "unit": "M3",
        "unit_of_measure": unit.json()["id"], "quantity": "120", "rate": "2500",
        "work_breakdown_item": child.json()["id"], "work_package": package.json()["id"],
    })
    assert boq.status_code == 201, boq.content
    assert boq.json()[0]["work_package"] == package.json()["id"]
    assert boq.json()[0]["unit_of_measure"] == unit.json()["id"]
    assert call(client, "get", f"/api/v1/projects/{project['id']}/road-alignments/", org).json() == []


def test_road_alignment_sections_validate_station_chainage_and_overlap():
    client, org = register()
    project = _project(client, org, "RD-001", "Road project")
    site = _site(client, org, project)
    alignment = call(client, "post", f"/api/v1/projects/{project['id']}/road-alignments/", org, {
        "site": site["id"], "code": "MAIN", "name": "Main alignment",
        "start_chainage_m": "0", "end_chainage_m": "2000",
    })
    assert alignment.status_code == 201, alignment.content
    section = call(client, "post", f"/api/v1/road-alignments/{alignment.json()['id']}/sections/", org, {
        "code": "S1", "name": "Section one", "start_chainage_m": "0", "end_chainage_m": "1000",
        "start_station": "0+000", "end_station": "1+000",
    })
    assert section.status_code == 201, section.content
    bad_station = call(client, "post", f"/api/v1/road-alignments/{alignment.json()['id']}/sections/", org, {
        "code": "S2", "name": "Wrong station", "start_chainage_m": "1000", "end_chainage_m": "1500",
        "start_station": "1+001",
    })
    assert bad_station.status_code == 400
    overlap = call(client, "post", f"/api/v1/road-alignments/{alignment.json()['id']}/sections/", org, {
        "code": "S3", "name": "Overlapping section", "start_chainage_m": "500", "end_chainage_m": "1500",
    })
    assert overlap.status_code == 400


def test_work_package_and_location_reject_cross_project_relationships_and_cycles():
    client, org = register()
    project_a = _project(client, org, "A-001", "Project A")
    project_b = _project(client, org, "B-001", "Project B")
    site_b = _site(client, org, project_b, "SITE-B")
    root = call(client, "post", f"/api/v1/projects/{project_a['id']}/wbs/", org, {
        "code": "ROOT", "name": "Root",
    })
    assert root.status_code == 201
    invalid_package = call(client, "post", f"/api/v1/projects/{project_a['id']}/work-packages/", org, {
        "site": site_b["id"], "code": "BAD", "name": "Cross-project site",
    })
    assert invalid_package.status_code == 400
    child = call(client, "post", f"/api/v1/projects/{project_a['id']}/wbs/", org, {
        "parent": root.json()["id"], "code": "CHILD", "name": "Child",
    })
    assert child.status_code == 201
    cycle = call(client, "patch", f"/api/v1/wbs-items/{root.json()['id']}/", org, {
        "parent": child.json()["id"],
    })
    assert cycle.status_code == 400


def test_engineering_location_supports_building_hierarchy_and_chainage_requires_both_bounds():
    client, org = register()
    project = _project(client, org, "BLD-002")
    site = _site(client, org, project, "BLD-SITE")
    parent = call(client, "post", f"/api/v1/projects/{project['id']}/engineering-locations/", org, {
        "site": site["id"], "code": "BLOCK-A", "name": "Block A", "location_type": "building",
    })
    assert parent.status_code == 201, parent.content
    room = call(client, "post", f"/api/v1/projects/{project['id']}/engineering-locations/", org, {
        "site": site["id"], "parent": parent.json()["id"], "code": "ROOM-01",
        "name": "Room 01", "location_type": "room",
    })
    assert room.status_code == 201, room.content
    invalid = call(client, "post", f"/api/v1/projects/{project['id']}/engineering-locations/", org, {
        "code": "BAD-LOC", "name": "Incomplete chainage", "start_chainage_m": "20",
    })
    assert invalid.status_code == 400


def test_engineering_structure_is_tenant_scoped_and_permissions_are_separate_from_money_actions():
    client_a, org_a = register("engineering-a@example.com", "Engineering A")
    client_b, org_b = register("engineering-b@example.com", "Engineering B")
    project = _project(client_a, org_a, "TENANT-A")
    created = call(client_a, "post", f"/api/v1/projects/{project['id']}/wbs/", org_a, {
        "code": "WBS-1", "name": "Tenant A work",
    })
    assert created.status_code == 201
    hidden = call(client_b, "get", f"/api/v1/projects/{project['id']}/wbs/", org_b)
    assert hidden.status_code == 404
    from apps.access.services import has_permission
    from apps.accounts.models import User
    from apps.core.tenancy import organization_context

    staff_client(org_b, "Accountant", "engineering-accountant@example.com")
    user = User.objects.get(email="engineering-accountant@example.com")
    with organization_context(org_b):
        assert has_permission(user, "construction.engineering.structure.view", organization_id=org_b)
        assert not has_permission(user, "construction.engineering.structure.manage", organization_id=org_b.pk)
