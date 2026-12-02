"""HTTP-level regressions: documents with lines, and accepting an accountant invitation."""
import json

import pytest

from tests.test_properties import call, make_contact, register

pytestmark = pytest.mark.django_db


def _accounts(client, org):
    rows = call(client, "get", "/api/v1/accounts/", org).json()
    pick = lambda category: next(a for a in rows if a["category"] == category)
    return pick("income"), pick("expense"), pick("liability"), pick("asset")


def _invoice(customer, revenue, number="INV-1", **extra):
    return {
        "number": number, "customer": customer["id"], "document_date": "2027-01-10", "due_date": "2027-01-24",
        "currency": "NGN",
        "lines": [{"description": "Consulting", "quantity": "2", "unit_price": "5000", "revenue_account": revenue["id"]}],
        **extra,
    }


def _bill(supplier, expense, number="BILL-1", **extra):
    return {
        "number": number, "supplier": supplier["id"], "document_date": "2027-01-10", "due_date": "2027-01-24",
        "currency": "NGN",
        "lines": [{"description": "Cement", "quantity": "4", "unit_price": "2500", "expense_account": expense["id"]}],
        **extra,
    }


def test_sales_invoice_with_lines_can_be_created_updated_and_posted_over_http():
    client, org = register()
    customer = make_contact(client, org, "Ada Customer", "customer")
    revenue, _, vat, _ = _accounts(client, org)

    created = call(client, "post", "/api/v1/sales-invoices/", org, _invoice(customer, revenue))
    assert created.status_code == 201, created.content
    body = created.json()
    assert body["status"] == "draft" and body["total"] == "10000.0000"
    assert body["lines"][0]["revenue_account"] == revenue["id"]

    taxed = _invoice(customer, revenue, "INV-2")
    taxed["lines"][0].update({"tax_amount": "750", "tax_account": vat["id"]})
    assert call(client, "post", "/api/v1/sales-invoices/", org, taxed).status_code == 201

    replaced = call(client, "patch", f"/api/v1/sales-invoices/{body['id']}/", org, {"lines": [
        {"description": "Revised", "quantity": "1", "unit_price": "7000", "revenue_account": revenue["id"]}]})
    assert replaced.status_code == 200, replaced.content
    assert replaced.json()["total"] == "7000.0000"

    posted = call(client, "post", f"/api/v1/sales-invoices/{body['id']}/post/", org, {})
    assert posted.status_code == 200 and posted.json()["status"] == "posted"


def test_invoice_lines_only_accept_this_companys_income_accounts():
    client, org = register()
    other, other_org = register("other@example.com", "Other Co")
    customer = make_contact(client, org, "Ada Customer", "customer")
    revenue, expense, _, _ = _accounts(client, org)
    foreign_revenue, _, _, _ = _accounts(other, other_org)

    wrong_kind = call(client, "post", "/api/v1/sales-invoices/", org, _invoice(customer, expense))
    assert wrong_kind.status_code == 400 and "revenue_account" in json.dumps(wrong_kind.json())
    foreign = call(client, "post", "/api/v1/sales-invoices/", org, _invoice(customer, foreign_revenue))
    assert foreign.status_code == 400 and "revenue_account" in json.dumps(foreign.json())
    assert call(client, "post", "/api/v1/sales-invoices/", org, _invoice(customer, revenue)).status_code == 201


def test_invoices_and_bills_must_have_at_least_one_line():
    client, org = register()
    customer = make_contact(client, org, "Ada Customer", "customer")
    supplier = make_contact(client, org, "Bola Supplies", "supplier")
    revenue, expense, _, _ = _accounts(client, org)

    assert call(client, "post", "/api/v1/sales-invoices/", org, _invoice(customer, revenue, lines=[])).status_code == 400
    assert call(client, "post", "/api/v1/purchase-bills/", org, _bill(supplier, expense, lines=[])).status_code == 400
    invoice = call(client, "post", "/api/v1/sales-invoices/", org, _invoice(customer, revenue)).json()
    bill = call(client, "post", "/api/v1/purchase-bills/", org, _bill(supplier, expense)).json()
    assert call(client, "patch", f"/api/v1/sales-invoices/{invoice['id']}/", org, {"lines": []}).status_code == 400
    assert call(client, "patch", f"/api/v1/purchase-bills/{bill['id']}/", org, {"lines": []}).status_code == 400
    # a header-only edit still works and keeps the lines
    kept = call(client, "patch", f"/api/v1/sales-invoices/{invoice['id']}/", org, {"notes": "Thanks"})
    assert kept.status_code == 200 and len(kept.json()["lines"]) == 1


def test_purchase_bill_with_lines_can_be_created_and_posted_over_http():
    client, org = register()
    supplier = make_contact(client, org, "Bola Supplies", "supplier")
    _, expense, _, input_tax = _accounts(client, org)

    created = call(client, "post", "/api/v1/purchase-bills/", org, _bill(supplier, expense))
    assert created.status_code == 201, created.content
    bill = created.json()
    assert bill["status"] == "draft" and bill["total"] == "10000.0000"
    assert bill["lines"][0]["expense_account"] == expense["id"]

    taxed = _bill(supplier, expense, "BILL-2")
    taxed["lines"][0].update({"tax_amount": "500", "tax_account": input_tax["id"]})
    assert call(client, "post", "/api/v1/purchase-bills/", org, taxed).status_code == 201

    revenue, _, _, _ = _accounts(client, org)
    wrong = _bill(supplier, revenue, "BILL-3")
    wrong["lines"][0]["expense_account"] = revenue["id"]
    assert call(client, "post", "/api/v1/purchase-bills/", org, wrong).status_code == 400

    posted = call(client, "post", f"/api/v1/purchase-bills/{bill['id']}/post/", org, {})
    assert posted.status_code == 200 and posted.json()["status"] == "posted"


def _post(client, url, data):
    return client.post(url, json.dumps(data), content_type="application/json")


def test_client_can_accept_an_accountant_invitation_over_http():
    owner, org = register("owner@biz.com", "Biz Ltd")
    firm, firm_org = register("acct@firm.com", "Firm LLP")
    invite = call(firm, "post", "/api/v1/accountant-invitations/", firm_org, {
        "email": "owner@biz.com", "requested_permissions": ["accounting.journal.view", "reports.report.view"]})
    assert invite.status_code == 201, invite.content
    token = invite.json()["token"]

    # an unknown or non-grantable permission is a clean 400, never a server error
    for bad in ("not.a.permission", "access.role.manage"):
        refused = _post(owner, "/api/v1/accountant-invitations/accept/", {
            "token": token, "client_organization_id": org, "approved_permissions": [bad]})
        assert refused.status_code == 400, refused.content

    accepted = _post(owner, "/api/v1/accountant-invitations/accept/", {
        "token": token, "client_organization_id": org,
        "approved_permissions": ["accounting.journal.view", "reports.report.view"]})
    assert accepted.status_code == 201, accepted.content
    grant = accepted.json()
    assert grant["client_organization_id"] == org and grant["accountant_organization_id"] == firm_org
    assert grant["status"] == "active"
    assert sorted(grant["permissions"]) == ["accounting.journal.view", "reports.report.view"]

    # the firm can now read the client's reports, and only those
    report = call(firm, "get", "/api/v1/reports/trial-balance/?as_of=2027-01-31", org)
    assert report.status_code == 200
    assert call(firm, "post", "/api/v1/contacts/", org, {"display_name": "Nope"}).status_code == 403
    listed = call(owner, "get", "/api/v1/accountant-access/", org).json()
    assert [g["accountant_organization_name"] for g in listed] == ["Firm LLP"]

    # a used invitation cannot be accepted twice
    again = _post(owner, "/api/v1/accountant-invitations/accept/", {
        "token": token, "client_organization_id": org, "approved_permissions": ["accounting.journal.view"]})
    assert again.status_code == 400
