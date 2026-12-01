import pytest

from apps.access.services import has_permission
from apps.core.tenancy import organization_context
from apps.organizations.models import Organization
from tests.test_properties import call, make_contact, register, staff_client


pytestmark = pytest.mark.django_db


def make_project(client, org, code="SITE-P-01"):
    customer = make_contact(client, org, "Civic Works Client", "customer")
    response = call(client, "post", "/api/v1/projects/", org, {
        "code": code, "name": "Civic Works", "client": customer["id"],
        "contract_value": "25000000",
    })
    assert response.status_code == 201, response.content
    return response.json()


def make_site(client, org, project, code="SITE-01", **extra):
    response = call(client, "post", f"/api/v1/projects/{project['id']}/sites/", org, {
        "site_code": code, "name": f"Work area {code}", "site_type": "building",
        **extra,
    })
    assert response.status_code == 201, response.content
    return response.json()


def make_report(client, org, site, report_date="2026-12-01"):
    response = call(client, "post", f"/api/v1/project-sites/{site['id']}/daily-reports/", org, {
        "report_date": report_date,
        "weather": "Sunny",
        "working_conditions": "Dry and suitable",
        "workers_on_site": 18,
        "work_activities": "Foundation excavation and blinding",
        "work_progress": "Excavation completed on the north wing",
        "quantities_completed": [{"item": "excavation", "quantity": "24", "unit": "m3"}],
        "materials_received": [{"item": "cement", "quantity": 40, "unit": "bags"}],
        "materials_used": [{"item": "cement", "quantity": 12, "unit": "bags"}],
        "equipment_present": [{"name": "excavator", "status": "operational"}],
        "delays_and_reasons": "None",
        "site_instructions": "Maintain temporary drainage",
        "safety_observations": "PPE compliance observed",
        "safety_incidents": "No incidents reported",
        "general_remarks": "Work proceeded as planned",
    })
    assert response.status_code == 201, response.content
    return response.json()


def test_multiple_sites_can_exist_under_one_project_and_codes_are_scoped_to_project():
    client, org = register()
    project = make_project(client, org)
    first = make_site(client, org, project, "NORTH")
    second = make_site(client, org, project, "SOUTH")
    assert first["id"] != second["id"]
    assert len(call(client, "get", f"/api/v1/projects/{project['id']}/sites/", org).json()) == 2
    duplicate = call(client, "post", f"/api/v1/projects/{project['id']}/sites/", org, {
        "site_code": "NORTH", "name": "Duplicate",
    })
    assert duplicate.status_code in (400, 409)


def test_site_manager_must_be_an_active_member_of_the_same_organization():
    client_a, org_a = register("site-owner-a@example.com", "Alpha Works")
    client_b, org_b = register("site-owner-b@example.com", "Beta Works")
    project = make_project(client_a, org_a)
    site_manager_b = staff_client(org_b, "Site Manager", "site-manager-b@example.com")
    # Obtain the second organization's user from its authenticated session.
    response = call(site_manager_b, "get", "/api/v1/me/", org_b)
    assert response.status_code == 200
    from apps.accounts.models import User
    manager = User.objects.get(email="site-manager-b@example.com")
    invalid = call(client_a, "post", f"/api/v1/projects/{project['id']}/sites/", org_a, {
        "site_code": "CROSS", "name": "Cross-company assignment", "site_manager": str(manager.pk),
    })
    assert invalid.status_code == 400


def test_daily_report_is_unique_per_site_and_date():
    client, org = register()
    project = make_project(client, org)
    site = make_site(client, org, project)
    make_report(client, org, site, "2026-12-01")
    duplicate = call(client, "post", f"/api/v1/project-sites/{site['id']}/daily-reports/", org, {
        "report_date": "2026-12-01",
    })
    assert duplicate.status_code in (400, 409)
    next_day = call(client, "post", f"/api/v1/project-sites/{site['id']}/daily-reports/", org, {
        "report_date": "2026-12-02",
    })
    assert next_day.status_code == 201, next_day.content


def test_report_submission_approval_immutability_and_audited_correction():
    client, org = register()
    project = make_project(client, org)
    site = make_site(client, org, project)
    report = make_report(client, org, site)
    entry = call(client, "post", f"/api/v1/daily-reports/{report['id']}/entries/", org, {
        "entry_type": "work_performed", "description": "Reinforcement fixed",
        "entry_time": "10:30:00", "notes": "North footing",
    })
    assert entry.status_code == 201, entry.content

    submitted = call(client, "post", f"/api/v1/daily-reports/{report['id']}/submit/", org, {})
    assert submitted.status_code == 200, submitted.content
    assert submitted.json()["status"] == "submitted"
    assert submitted.json()["submitted_by"] is not None
    assert submitted.json()["submitted_at"] is not None

    blocked_edit = call(client, "patch", f"/api/v1/daily-reports/{report['id']}/", org, {
        "work_progress": "Silently changed after submission",
    })
    assert blocked_edit.status_code == 409
    blocked_entry = call(client, "post", f"/api/v1/daily-reports/{report['id']}/entries/", org, {
        "entry_type": "other", "description": "Late entry",
    })
    assert blocked_entry.status_code == 409

    approved = call(client, "post", f"/api/v1/daily-reports/{report['id']}/approve/", org, {})
    assert approved.status_code == 200, approved.content
    assert approved.json()["status"] == "approved"
    assert approved.json()["approved_by"] is not None
    assert approved.json()["approved_at"] is not None

    correction = call(client, "post", f"/api/v1/daily-reports/{report['id']}/corrections/", org, {
        "reason": "Correct the recorded workforce count after checking the signed attendance sheet.",
        "proposed_changes": {"workers_on_site": 21, "general_remarks": "Attendance reconciled."},
    })
    assert correction.status_code == 201, correction.content
    applied = call(client, "post", f"/api/v1/diary-corrections/{correction.json()['id']}/apply/", org, {})
    assert applied.status_code == 200, applied.content
    assert applied.json()["status"] == "applied"
    assert applied.json()["before_snapshot"]["workers_on_site"] == 18
    assert applied.json()["after_snapshot"]["workers_on_site"] == 21
    refreshed = call(client, "get", f"/api/v1/daily-reports/{report['id']}/", org).json()
    assert refreshed["status"] == "approved"
    assert refreshed["workers_on_site"] == 21
    assert refreshed["approved_at"] == approved.json()["approved_at"]


def test_site_manager_can_prepare_and_submit_assigned_site_but_cannot_approve_or_account():
    owner, org = register()
    project = make_project(owner, org)
    manager = staff_client(org, "Site Manager", "site-manager@example.com")
    from apps.accounts.models import User
    manager_user = User.objects.get(email="site-manager@example.com")
    site = make_site(owner, org, project, "ASSIGNED", site_manager=str(manager_user.pk))
    other_site = make_site(owner, org, project, "UNASSIGNED")

    visible = call(manager, "get", f"/api/v1/projects/{project['id']}/sites/", org)
    assert visible.status_code == 200
    assert [row["id"] for row in visible.json()] == [site["id"]]

    report = make_report(manager, org, site)
    assert call(manager, "post", f"/api/v1/daily-reports/{report['id']}/submit/", org, {}).status_code == 200
    assert call(manager, "post", f"/api/v1/daily-reports/{report['id']}/approve/", org, {}).status_code == 403
    assert call(manager, "get", f"/api/v1/project-sites/{other_site['id']}/daily-reports/", org).status_code == 404

    with organization_context(org):
        assert has_permission(manager_user, "construction.diary.prepare", org)
        assert has_permission(manager_user, "construction.diary.submit", org)
        assert not has_permission(manager_user, "construction.diary.approve", org)
        assert not has_permission(manager_user, "accounting.journal.view", org)
        assert not has_permission(manager_user, "payments.payment.post", org)


def test_diary_entry_creation_is_permission_protected():
    owner, org = register()
    project = make_project(owner, org)
    site = make_site(owner, org, project)
    report = make_report(owner, org, site)
    employee = staff_client(org, "Employee", "site-diary-employee@example.com")
    denied = call(employee, "post", f"/api/v1/daily-reports/{report['id']}/entries/", org, {
        "entry_type": "delay", "description": "Unpermitted entry",
    })
    assert denied.status_code == 403
    allowed = call(owner, "post", f"/api/v1/daily-reports/{report['id']}/entries/", org, {
        "entry_type": "delay", "description": "Concrete delivery arrived late",
        "entry_time": "13:15:00", "notes": "Supplier vehicle delayed",
    })
    assert allowed.status_code == 201, allowed.content


def test_organisation_isolation_for_sites_reports_and_entries():
    client_a, org_a = register("construction-a@example.com", "Construction A")
    client_b, org_b = register("construction-b@example.com", "Construction B")
    project = make_project(client_a, org_a)
    site = make_site(client_a, org_a, project)
    report = make_report(client_a, org_a, site)

    assert call(client_b, "get", f"/api/v1/project-sites/{site['id']}/", org_b).status_code == 404
    assert call(client_b, "get", f"/api/v1/project-sites/{site['id']}/daily-reports/", org_b).status_code == 404
    assert call(client_b, "get", f"/api/v1/daily-reports/{report['id']}/", org_b).status_code == 404
    assert call(client_b, "post", f"/api/v1/daily-reports/{report['id']}/approve/", org_b, {}).status_code == 404
    assert call(client_b, "get", f"/api/v1/projects/{project['id']}/sites/", org_b).status_code == 404
