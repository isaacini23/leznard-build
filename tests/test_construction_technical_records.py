import pytest

from tests.test_construction_engineering_structure import _project, _site
from tests.test_properties import call, register


pytestmark = pytest.mark.django_db


def _road_section(client, org, project, site, code="RD-SITE"):
    alignment = call(client, "post", f"/api/v1/projects/{project['id']}/road-alignments/", org, {
        "site": site["id"], "code": "MAIN", "name": "Main road alignment",
        "start_chainage_m": "0", "end_chainage_m": "5000",
    })
    assert alignment.status_code == 201, alignment.content
    section = call(client, "post", f"/api/v1/road-alignments/{alignment.json()['id']}/sections/", org, {
        "code": code, "name": "Road section", "start_chainage_m": "0", "end_chainage_m": "1000",
    })
    assert section.status_code == 201, section.content
    return section.json()


def test_earthwork_records_capture_quantities_chainage_and_quality_fields():
    client, org = register()
    project = _project(client, org, "CIV-001", "Road earthworks")
    site = _site(client, org, project)
    section = _road_section(client, org, project, site)
    response = call(client, "post", f"/api/v1/projects/{project['id']}/earthworks/", org, {
        "site": site["id"], "road_section": section["id"], "code": "EW-001",
        "activity": "embankment", "material_classification": "Lateritic fill",
        "start_chainage_m": "100", "end_chainage_m": "250", "quantity_m3": "850.500",
        "moisture_content_pct": "8.5", "compaction_pct": "96.0",
        "test_reference": "FDT-001", "status": "completed",
    })
    assert response.status_code == 201, response.content
    assert response.json()["quantity_m3"] == "850.500"
    assert response.json()["test_reference"] == "FDT-001"
    listed = call(client, "get", f"/api/v1/projects/{project['id']}/earthworks/", org)
    assert listed.status_code == 200
    assert len(listed.json()) == 1


def test_earthwork_rejects_invalid_quality_percentages_and_chainage():
    client, org = register()
    project = _project(client, org, "CIV-002")
    site = _site(client, org, project)
    bad_percentage = call(client, "post", f"/api/v1/projects/{project['id']}/earthworks/", org, {
        "site": site["id"], "code": "EW-BAD", "activity": "compaction",
        "quantity_m3": "20", "compaction_pct": "115",
    })
    assert bad_percentage.status_code == 400
    incomplete_chainage = call(client, "post", f"/api/v1/projects/{project['id']}/earthworks/", org, {
        "site": site["id"], "code": "EW-CHAIN", "activity": "excavation",
        "quantity_m3": "20", "start_chainage_m": "20",
    })
    assert incomplete_chainage.status_code == 400


def test_pavement_layer_calculates_volume_and_enforces_section_bounds():
    client, org = register()
    project = _project(client, org, "CIV-003", "Pavement works")
    site = _site(client, org, project)
    section = _road_section(client, org, project, site)
    created = call(client, "post", f"/api/v1/projects/{project['id']}/pavement-layers/", org, {
        "site": site["id"], "road_section": section["id"], "code": "PAV-SB-001",
        "layer_type": "subbase", "material": "Granular material",
        "start_chainage_m": "100", "end_chainage_m": "200",
        "thickness_mm": "200", "width_m": "7.000", "compaction_pct": "98",
    })
    assert created.status_code == 201, created.content
    assert created.json()["estimated_volume_m3"] == "140.000"
    outside = call(client, "post", f"/api/v1/projects/{project['id']}/pavement-layers/", org, {
        "site": site["id"], "road_section": section["id"], "code": "PAV-BAD",
        "layer_type": "base", "material": "Crushed stone",
        "start_chainage_m": "900", "end_chainage_m": "1100",
        "thickness_mm": "150", "width_m": "7",
    })
    assert outside.status_code == 400


def test_bridge_and_drainage_registers_validate_structural_dimensions():
    client, org = register()
    project = _project(client, org, "CIV-004", "Bridge and drainage")
    site = _site(client, org, project)
    section = _road_section(client, org, project, site)
    bridge = call(client, "post", f"/api/v1/projects/{project['id']}/bridges/", org, {
        "site": site["id"], "code": "BR-001", "name": "River crossing",
        "bridge_type": "beam", "foundation_type": "pile", "span_count": 3,
        "total_length_m": "72.500", "deck_width_m": "9.000", "chainage_m": "1250",
    })
    assert bridge.status_code == 201, bridge.content
    pipe_without_diameter = call(client, "post", f"/api/v1/projects/{project['id']}/drainage/", org, {
        "site": site["id"], "code": "DR-BAD", "drainage_type": "pipe_culvert",
        "length_m": "18",
    })
    assert pipe_without_diameter.status_code == 400
    drain = call(client, "post", f"/api/v1/projects/{project['id']}/drainage/", org, {
        "site": site["id"], "road_section": section["id"], "code": "DR-001", "drainage_type": "side_drain",
        "material": "Reinforced concrete", "flow_direction": "left",
        "start_chainage_m": "200", "end_chainage_m": "280", "length_m": "80",
        "width_mm": "600", "depth_mm": "750", "invert_level_in_m": "12.500",
        "invert_level_out_m": "12.100",
    })
    assert drain.status_code == 201, drain.content
    assert drain.json()["invert_level_out_m"] == "12.100"
    outside_section = call(client, "post", f"/api/v1/projects/{project['id']}/drainage/", org, {
        "site": site["id"], "road_section": section["id"],
        "code": "DR-OUTSIDE", "drainage_type": "culvert",
        "start_chainage_m": "950", "end_chainage_m": "1050",
    })
    assert outside_section.status_code == 400


def test_technical_records_are_tenant_scoped_and_cannot_reference_another_projects_road():
    client_a, org_a = register("civil-a@example.com", "Civil A")
    client_b, org_b = register("civil-b@example.com", "Civil B")
    project_a = _project(client_a, org_a, "CIV-A")
    site_a = _site(client_a, org_a, project_a)
    project_b = _project(client_b, org_b, "CIV-B")
    site_b = _site(client_b, org_b, project_b)
    section_b = _road_section(client_b, org_b, project_b, site_b)
    cross_project = call(client_a, "post", f"/api/v1/projects/{project_a['id']}/pavement-layers/", org_a, {
        "site": site_a["id"], "road_section": section_b["id"], "code": "CROSS",
        "layer_type": "base", "material": "Crushed stone",
        "start_chainage_m": "10", "end_chainage_m": "100",
        "thickness_mm": "150", "width_m": "7",
    })
    assert cross_project.status_code == 400
    hidden = call(client_b, "get", f"/api/v1/projects/{project_a['id']}/earthworks/", org_b)
    assert hidden.status_code == 404
