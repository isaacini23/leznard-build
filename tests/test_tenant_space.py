from datetime import date, timedelta

import pytest
from rest_framework.test import APIClient
from django.core.management import call_command

from apps.accounting.models import Account
from apps.core.tenancy import organization_context
from tests.test_owner_rent_actions import call
from tests.test_properties import make_contact, make_property, register, staff_client
from tests.test_rent_management import active_tenancy, configure_schedule
from tests.test_property_profitability import create_property_rent_invoice

pytestmark = pytest.mark.django_db


def setup_rent(client, org, *, fee=None):
    """A tenancy with one posted rent invoice (120,000, due 5 days after 2027-01-31)."""
    _, unit, tenant, tenancy = active_tenancy(client, org)
    sched = configure_schedule(client, org, tenancy, next_date="2027-01-31")
    if fee:
        r = call(client, "patch", f"/api/v1/tenancies/{tenancy['id']}/rent-schedule/", org, fee)
        assert r.status_code == 200, r.content
    charge = call(client, "post", f"/api/v1/rent-schedules/{sched['id']}/generate/", org, {"post": True}).json()
    return unit, tenant, tenancy, charge


# ---- late fees ----------------------------------------------------------------------------


def test_late_fee_charged_once_after_grace_and_only_when_configured():
    c, org = register()
    unit, tenant, tenancy, charge = setup_rent(c, org, fee={"late_fee_percent": "5", "late_fee_flat": "1000", "late_fee_grace_days": 3})
    due = date(2027, 2, 5)
    from apps.properties.tenant_space import apply_late_fees
    with organization_context(org):
        assert apply_late_fees(due + timedelta(days=3))["charged"] == 0  # still inside the grace period
        r = apply_late_fees(due + timedelta(days=4), post=True)
        assert r["charged"] == 1 and r["fees"][0]["fee"] == "7000.00"  # 1000 + 5% of 120,000
        assert apply_late_fees(due + timedelta(days=30))["charged"] == 0  # never twice


def test_no_fee_when_not_configured_or_already_paid():
    c, org = register()
    unit, tenant, tenancy, charge = setup_rent(c, org)  # no fee configured
    from apps.properties.tenant_space import apply_late_fees
    with organization_context(org):
        assert apply_late_fees(date(2027, 6, 1))["charged"] == 0
    c2, org2 = register("second@example.com", "Other Co")
    u, t, ten, ch = setup_rent(c2, org2, fee={"late_fee_flat": "500"})
    call(c2, "post", f"/api/v1/rent-charges/{ch['id']}/pay/", org2, {"account": str(_bank(org2))})
    with organization_context(org2):
        assert apply_late_fees(date(2027, 6, 1))["charged"] == 0  # paid in full


def _bank(org):
    with organization_context(org):
        return Account.objects.filter(account_type="bank").first().pk


def test_late_fee_api_and_command_and_permissions():
    c, org = register()
    setup_rent(c, org, fee={"late_fee_flat": "500"})
    r = call(c, "post", "/api/v1/rent-schedules/apply-late-fees/", org, {})
    assert r.status_code == 200 and r.json()["charged"] == 0  # not overdue yet in real time
    call_command("generate_rent_invoices", "--late-fees", "--date", "2027-03-01")
    emp = staff_client(org, "Employee", "emp@example.com")
    assert call(emp, "post", "/api/v1/rent-schedules/apply-late-fees/", org, {}).status_code == 403


# ---- reminders ------------------------------------------------------------------------------


def test_reminders_have_message_text_for_overdue_and_upcoming():
    c, org = register()
    setup_rent(c, org)
    from apps.properties.tenant_space import rent_reminders
    with organization_context(org):
        up = rent_reminders(date(2027, 2, 3), days_before=3)
        assert up[0]["kind"] == "upcoming" and "120,000.00" in up[0]["message"] and "Ada Tenant" in up[0]["message"]
        late = rent_reminders(date(2027, 2, 20))
        assert late[0]["kind"] == "overdue" and "15 day(s) overdue" in late[0]["message"]
        assert rent_reminders(date(2027, 1, 1), days_before=3) == []
    assert call(c, "get", "/api/v1/reports/rent-reminders/?days_before=x", org).status_code == 400
    assert call(c, "get", "/api/v1/reports/rent-reminders/", org).status_code == 200


# ---- owner payouts --------------------------------------------------------------------------


def test_owner_payout_posts_to_ledger_and_cannot_exceed_what_is_owed():
    c, org = register()
    prop, tenant, invoice_id = create_property_rent_invoice(c, org)
    bank = _bank(org)
    r = call(c, "post", "/api/v1/payments/", org, {
        "payment_type": "customer_receipt", "payment_date": "2027-01-15", "contact": tenant["id"],
        "account": str(bank), "amount": "100000", "currency": "NGN",
        "allocations": [{"sales_invoice": invoice_id, "amount": "100000"}]})
    call(c, "post", f"/api/v1/payments/{r.json()['id']}/post/", org)
    o1 = make_contact(c, org, "Chief Bello", "property_owner")
    o2 = make_contact(c, org, "Mrs Eze", "landlord")
    call(c, "post", f"/api/v1/properties/{prop['id']}/ownerships/", org, {"owner": o1["id"], "share_percent": "60"})
    call(c, "post", f"/api/v1/properties/{prop['id']}/ownerships/", org, {"owner": o2["id"], "share_percent": "40"})
    url = f"/api/v1/properties/{prop['id']}/owner-payouts/"
    period = {"period_start": "2027-01-01", "period_end": "2027-01-31", "account": str(bank)}
    assert call(c, "post", url, org, {**period, "owner": o1["id"], "amount": "70000"}).status_code == 400  # owed 60,000
    ok = call(c, "post", url, org, {**period, "owner": o1["id"], "amount": "25000", "payout_date": "2027-02-02"})
    assert ok.status_code == 201, ok.content
    st = call(c, "get", f"/api/v1/properties/{prop['id']}/owner-statement/?start=2027-01-01&end=2027-01-31", org).json()
    bello = next(o for o in st["owners"] if o["owner"] == "Chief Bello")
    assert bello["amount"] == "60000.00" and bello["paid"] == "25000.00" and bello["outstanding"] == "35000.00"
    rest = call(c, "post", url, org, {**period, "owner": o1["id"]})  # default: all that is still owed
    assert rest.status_code == 201 and rest.json()["amount"] == "35000.00"
    assert call(c, "post", url, org, {**period, "owner": o1["id"]}).status_code == 400  # nothing left
    stranger = make_contact(c, org, "Random", "property_owner")
    assert call(c, "post", url, org, {**period, "owner": stranger["id"]}).status_code == 400  # not an owner
    assert len(call(c, "get", url, org).json()) == 2
    emp = staff_client(org, "Employee", "emp@example.com")
    assert call(emp, "post", url, org, {**period, "owner": o2["id"]}).status_code == 403
    tb = call(c, "get", "/api/v1/reports/trial-balance/?as_of=2027-12-31", org).json()
    rows = {x["code"]: x for x in tb["rows"]}
    assert rows["3300"]["debit"] == "60000.00" and tb["balanced"]


# ---- tenant portal --------------------------------------------------------------------------


def portal_setup():
    """A landlord company with a tenant who has accepted a portal invitation."""
    c, org = register()
    unit, tenant, tenancy, charge = setup_rent(c, org)
    invite = call(c, "post", f"/api/v1/contacts/{tenant['id']}/portal-invite/", org, {})
    assert invite.status_code == 201, invite.content
    tclient, _ = register("ada@example.com", "Ada Personal")
    acc = tclient.post("/api/v1/portal/accept/", {"token": invite.json()["token"]}, content_type="application/json")
    assert acc.status_code == 201, acc.content
    return c, org, unit, tenant, tenancy, charge, tclient, invite.json()["token"]


def test_tenant_sees_only_their_own_rent_deposit_and_can_report_a_repair():
    c, org, unit, tenant, tenancy, charge, t, token = portal_setup()
    home = t.get("/api/v1/portal/").json()
    assert home["tenant"] == "Ada Tenant" and home["tenancies"][0]["unit"] == "A1"
    assert home["tenancies"][0]["unit_id"] == unit["id"]
    assert home["base_currency"] == "NGN"
    rent = t.get("/api/v1/portal/rent/").json()
    assert len(rent) == 1 and rent[0]["balance"] == "120000.00" and rent[0]["status"] in ("overdue", "due")
    call(c, "post", f"/api/v1/rent-charges/{charge['id']}/pay/", org, {"account": str(_bank(org)), "amount": "20000"})
    assert t.get("/api/v1/portal/rent/").json()[0]["balance"] == "100000.00"
    assert t.get("/api/v1/portal/deposit/").json()["held"] == "0.00"
    rep = t.post("/api/v1/portal/maintenance/", {"unit": unit["id"], "title": "Leaking roof", "priority": "high"},
                 content_type="application/json")
    assert rep.status_code == 201, rep.content
    assert t.get("/api/v1/portal/maintenance/").json()[0]["title"] == "Leaking roof"
    # the landlord sees it as a normal maintenance request reported by the tenant
    mine = call(c, "get", "/api/v1/maintenance/?active=1", org).json()
    assert mine[0]["reported_by"] == tenant["id"] and mine[0]["priority"] == "high"
    # a tenant cannot report on a unit they do not rent, or without a title
    assert t.post("/api/v1/portal/maintenance/", {"unit": unit["id"], "title": " "}, content_type="application/json").status_code == 400
    other = call(c, "post", f"/api/v1/properties/{unit['property']}/units/", org, {"label": "Z9", "unit_type": "flat"}).json()
    assert t.post("/api/v1/portal/maintenance/", {"unit": other["id"], "title": "x"}, content_type="application/json").status_code == 400


def test_portal_company_list_is_user_scoped_and_supports_multiple_companies():
    landlord, org, unit, tenant, tenancy, charge, renter, _ = portal_setup()

    first = renter.get("/api/v1/portal/companies/")
    assert first.status_code == 200
    assert first.json() == [{"id": org, "name": "Acme Homes"}]

    second_landlord, second_org = register("second-landlord@example.com", "Second Landlord")
    second_unit, second_tenant, second_tenancy, second_charge = setup_rent(second_landlord, second_org)
    invitation = call(
        second_landlord, "post",
        f"/api/v1/contacts/{second_tenant['id']}/portal-invite/", second_org, {}
    )
    assert invitation.status_code == 201, invitation.content
    accepted = renter.post(
        "/api/v1/portal/accept/",
        {"token": invitation.json()["token"]},
        content_type="application/json",
    )
    assert accepted.status_code == 201, accepted.content

    companies = renter.get("/api/v1/portal/companies/")
    assert companies.status_code == 200
    assert {item["id"] for item in companies.json()} == {org, second_org}
    selected = renter.get(f"/api/v1/portal/?company={second_org}")
    assert selected.status_code == 200
    assert selected.json()["company"] == "Second Landlord"
    assert selected.json()["tenancies"][0]["unit_id"] == second_unit["id"]

    stranger, _ = register("no-portal@example.com", "No Portal Access")
    assert stranger.get("/api/v1/portal/companies/").status_code == 200
    assert stranger.get("/api/v1/portal/companies/").json() == []


def test_portal_is_private_to_the_tenant_and_invites_are_single_use():
    c, org, unit, tenant, tenancy, charge, t, token = portal_setup()
    # the landlord's staff and strangers have no portal access
    assert c.get("/api/v1/portal/").status_code == 403
    stranger, _ = register("stranger@example.com", "Stranger Co")
    assert stranger.get("/api/v1/portal/rent/").status_code == 403
    # the code cannot be used again, by another user or the same one
    assert stranger.post("/api/v1/portal/accept/", {"token": token}, content_type="application/json").status_code == 400
    assert t.post("/api/v1/portal/accept/", {"token": token}, content_type="application/json").status_code == 400
    assert stranger.post("/api/v1/portal/accept/", {"token": "junk"}, content_type="application/json").status_code == 400
    # a portal user cannot use company endpoints by sending the company header
    assert t.get("/api/v1/tenancies/", HTTP_X_ORGANIZATION_ID=org).status_code in (401, 403)
    assert t.get("/api/v1/contacts/", HTTP_X_ORGANIZATION_ID=org).status_code in (401, 403)


def test_second_tenant_data_never_leaks_and_invite_rules():
    c, org, unit, tenant, tenancy, charge, t, token = portal_setup()
    # another tenant in the same company with their own rent
    _, u2, t2, ten2 = None, None, make_contact(c, org, "Bola Tenant", "tenant"), None
    prop = make_property(c, org, "Second Court").json()
    unit2 = call(c, "post", f"/api/v1/properties/{prop['id']}/units/", org, {"label": "B1", "unit_type": "flat"}).json()
    ten2 = call(c, "post", "/api/v1/tenancies/", org, {"unit": unit2["id"], "tenant": t2["id"], "start_date": "2027-01-01", "rent_amount": "50000"}).json()
    call(c, "post", f"/api/v1/tenancies/{ten2['id']}/activate/", org)
    assert len(t.get("/api/v1/portal/").json()["tenancies"]) == 1
    assert all(r["unit"] == "A1" for r in t.get("/api/v1/portal/rent/").json())
    # invitations: tenants only, one portal per tenant
    owner = make_contact(c, org, "Chief", "property_owner")
    assert call(c, "post", f"/api/v1/contacts/{owner['id']}/portal-invite/", org, {}).status_code == 400
    assert call(c, "post", f"/api/v1/contacts/{tenant['id']}/portal-invite/", org, {}).status_code == 400  # already linked
    emp = staff_client(org, "Employee", "emp2@example.com")
    assert call(emp, "post", f"/api/v1/contacts/{t2['id']}/portal-invite/", org, {}).status_code == 403



# ---- renter portal API: tenancy, schedules, invoices and receipts -------------------------


def test_renter_can_read_only_their_own_tenancy_schedule_and_invoice():
    c, org, unit, tenant, tenancy, charge, renter, _ = portal_setup()

    tenancies = renter.get("/api/v1/portal/tenancies/")
    assert tenancies.status_code == 200
    assert len(tenancies.json()) == 1
    assert tenancies.json()[0]["id"] == tenancy["id"]
    assert tenancies.json()[0]["property"]["name"] == "Rent Court"
    assert tenancies.json()[0]["unit"]["label"] == "A1"
    assert tenancies.json()[0]["status"] == "active"

    detail = renter.get(f"/api/v1/portal/tenancies/{tenancy['id']}/")
    assert detail.status_code == 200
    assert detail.json()["rent_amount"] == "120000.00"

    schedules = renter.get("/api/v1/portal/rent-schedules/")
    assert schedules.status_code == 200
    assert len(schedules.json()) == 1
    assert schedules.json()[0]["tenancy_id"] == tenancy["id"]
    assert schedules.json()[0]["next_invoice_date"] == "2027-02-28"

    invoices = renter.get("/api/v1/portal/invoices/")
    assert invoices.status_code == 200
    assert len(invoices.json()) == 1
    invoice = invoices.json()[0]
    assert invoice["id"] == charge["invoice_id"]
    assert invoice["number"]
    assert invoice["total"] == "120000.0000"
    assert invoice["amount_due"] == "120000.0000"
    assert invoice["lines"]

    invoice_detail = renter.get(f"/api/v1/portal/invoices/{charge['invoice_id']}/")
    assert invoice_detail.status_code == 200
    assert invoice_detail.json()["id"] == charge["invoice_id"]


def test_renter_invoice_and_receipt_history_excludes_another_renter():
    c, org, unit, tenant, tenancy, charge, renter, _ = portal_setup()

    # Create a second renter and a separate posted rent invoice in the same company.
    prop = make_property(c, org, "Another Rent Court").json()
    unit2 = call(
        c, "post", f"/api/v1/properties/{prop['id']}/units/", org,
        {"label": "B1", "unit_type": "flat"},
    ).json()
    tenant2 = make_contact(c, org, "Bola Tenant", "tenant")
    tenancy2 = call(c, "post", "/api/v1/tenancies/", org, {
        "unit": unit2["id"], "tenant": tenant2["id"], "start_date": "2027-01-31",
        "rent_amount": "50000", "rent_frequency": "monthly",
    }).json()
    assert call(c, "post", f"/api/v1/tenancies/{tenancy2['id']}/activate/", org).status_code == 200
    schedule2 = configure_schedule(c, org, tenancy2, next_date="2027-01-31")
    charge2 = call(
        c, "post", f"/api/v1/rent-schedules/{schedule2['id']}/generate/", org, {"post": True}
    ).json()

    bank = _bank(org)
    own_payment = call(
        c, "post", f"/api/v1/rent-charges/{charge['id']}/pay/", org,
        {"account": str(bank), "amount": "20000", "reference": "RENTER-OWN-001"},
    )
    other_payment = call(
        c, "post", f"/api/v1/rent-charges/{charge2['id']}/pay/", org,
        {"account": str(bank), "reference": "OTHER-RENTER-001"},
    )
    assert own_payment.status_code == 200, own_payment.content
    assert other_payment.status_code == 200, other_payment.content

    invoices = renter.get("/api/v1/portal/invoices/").json()
    assert [row["id"] for row in invoices] == [charge["invoice_id"]]
    assert renter.get(f"/api/v1/portal/invoices/{charge2['invoice_id']}/").status_code == 404

    payments = renter.get("/api/v1/portal/payments/")
    assert payments.status_code == 200
    assert len(payments.json()) == 1
    assert payments.json()[0]["reference"] == "RENTER-OWN-001"
    assert payments.json()[0]["amount_allocated_to_rent"] == "20000.0000"

    receipts = renter.get("/api/v1/portal/receipts/")
    assert receipts.status_code == 200
    assert [row["id"] for row in receipts.json()] == [payments.json()[0]["id"]]
    assert all(row["reference"] != "OTHER-RENTER-001" for row in receipts.json())


def test_renter_cannot_access_another_renters_tenancy_or_another_organization():
    c, org, unit, tenant, tenancy, charge, renter, _ = portal_setup()

    other_prop = make_property(c, org, "Other Tenant Property").json()
    other_unit = call(
        c, "post", f"/api/v1/properties/{other_prop['id']}/units/", org,
        {"label": "C1", "unit_type": "flat"},
    ).json()
    other_tenant = make_contact(c, org, "Other Tenant", "tenant")
    other_tenancy = call(c, "post", "/api/v1/tenancies/", org, {
        "unit": other_unit["id"], "tenant": other_tenant["id"],
        "start_date": "2027-01-01", "rent_amount": "40000",
    }).json()
    call(c, "post", f"/api/v1/tenancies/{other_tenancy['id']}/activate/", org)

    assert renter.get(
        f"/api/v1/portal/tenancies/{other_tenancy['id']}/"
    ).status_code == 404

    other_company, other_org = register("another-owner@example.com", "Other Organization")
    _, _, foreign_tenancy, _ = setup_rent(other_company, other_org)
    assert renter.get(
        f"/api/v1/portal/tenancies/{foreign_tenancy['id']}/"
    ).status_code == 404
    assert renter.get(
        f"/api/v1/portal/tenancies/?company={other_org}"
    ).status_code == 403


def test_portal_empty_states_and_unauthenticated_requests():
    unauthenticated = APIClient()
    for url in (
        "/api/v1/portal/tenancies/",
        "/api/v1/portal/rent-schedules/",
        "/api/v1/portal/invoices/",
        "/api/v1/portal/payments/",
        "/api/v1/portal/receipts/",
    ):
        assert unauthenticated.get(url).status_code in (401, 403)

    landlord, org = register("landlord-empty@example.com", "Empty Portal Co")
    tenant = make_contact(landlord, org, "Tenant Without Lease", "tenant")
    invitation = call(
        landlord, "post", f"/api/v1/contacts/{tenant['id']}/portal-invite/", org, {}
    )
    assert invitation.status_code == 201
    renter, _ = register("empty-renter@example.com", "Renter Personal Account")
    accepted = renter.post(
        "/api/v1/portal/accept/", {"token": invitation.json()["token"]},
        content_type="application/json",
    )
    assert accepted.status_code == 201

    assert renter.get("/api/v1/portal/tenancies/").json() == []
    assert renter.get("/api/v1/portal/rent-schedules/").json() == []
    assert renter.get("/api/v1/portal/invoices/").json() == []
    assert renter.get("/api/v1/portal/payments/").json() == []
    assert renter.get("/api/v1/portal/receipts/").json() == []
    assert renter.get("/api/v1/portal/rent/").json() == []
