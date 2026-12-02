from datetime import date

import pytest

from apps.accounting.models import Account
from apps.accounting.services import create_default_chart_of_accounts
from apps.core.tenancy import organization_context
from apps.organizations.models import Organization
from apps.payments.models import Payment
from apps.sales.models import SalesInvoice
from tests.test_properties import call, make_contact, register

pytestmark = pytest.mark.django_db


def _make_invoice(organization_id, customer_id, number, state=SalesInvoice.Status.DRAFT):
    with organization_context(organization_id):
        return SalesInvoice.objects.create(
            customer_id=customer_id,
            number=number,
            document_date=date(2026, 1, 1),
            due_date=date(2026, 1, 31),
            currency="NGN",
            status=state,
        )


def test_sales_invoice_pagination_navigation_filtering_and_tenant_isolation():
    client_a, org_a = register("pagination-a@example.com", "Pagination A")
    client_b, org_b = register("pagination-b@example.com", "Pagination B")
    customer_a = make_contact(client_a, org_a, "Customer A", "customer")
    customer_b = make_contact(client_b, org_b, "Customer B")

    for index in range(27):
        state = SalesInvoice.Status.DRAFT if index % 2 == 0 else SalesInvoice.Status.VOID
        _make_invoice(org_a, customer_a["id"], f"PAGE-A-{index:02d}", state)
    _make_invoice(org_b, customer_b["id"], "PAGE-B-ONLY")

    first = call(client_a, "get", "/api/v1/sales-invoices/?page_size=5", org_a)
    assert first.status_code == 200, first.content
    payload = first.json()
    assert set(payload) == {"count", "next", "previous", "results"}
    assert payload["count"] == 27
    assert len(payload["results"]) == 5
    assert payload["next"] and payload["previous"] is None

    second = call(client_a, "get", "/api/v1/sales-invoices/?page=2&page_size=5", org_a)
    assert second.status_code == 200
    assert len(second.json()["results"]) == 5
    assert second.json()["previous"]

    filtered = call(
        client_a, "get",
        "/api/v1/sales-invoices/?status=draft&page_size=3", org_a,
    )
    assert filtered.status_code == 200
    assert filtered.json()["count"] == 14
    assert all(row["status"] == "draft" for row in filtered.json()["results"])

    invalid = call(client_a, "get", "/api/v1/sales-invoices/?page_size=abc", org_a)
    assert invalid.status_code == 400
    zero = call(client_a, "get", "/api/v1/sales-invoices/?page_size=0", org_a)
    assert zero.status_code == 400

    capped = call(client_a, "get", "/api/v1/sales-invoices/?page_size=101", org_a)
    assert capped.status_code == 200
    assert len(capped.json()["results"]) == 27


    with organization_context(org_a):
        organization = Organization.objects.get(pk=org_a)
        create_default_chart_of_accounts(organization)
        bank_account = Account.objects.get(account_type=Account.AccountType.BANK)
        payment = Payment.objects.create(
            payment_type=Payment.Type.CUSTOMER_RECEIPT,
            payment_date=date(2026, 1, 15),
            contact_id=customer_a["id"],
            account=bank_account,
            amount="100.00",
            currency="NGN",
        )
    allocations = call(
        client_a, "get", f"/api/v1/payments/{payment.pk}/allocations/", org_a
    )
    assert allocations.status_code == 200, allocations.content
    assert allocations.json() == {
        "count": 0, "next": None, "previous": None, "results": []
    }

    # The active organization context still scopes the underlying queryset before pagination.
    assert all("PAGE-B-ONLY" not in row["number"] for row in payload["results"])
    assert payload["count"] == 27


def test_major_list_endpoints_return_the_shared_pagination_envelope():
    client, org = register("pagination-envelope@example.com", "Pagination Envelope")
    paths = (
        "/api/v1/purchase-bills/",
        "/api/v1/payments/",
        "/api/v1/journals/",
        "/api/v1/bank-transactions/",
        "/api/v1/inventory/items/",
        "/api/v1/inventory/stores/",
        "/api/v1/inventory/stock-movements/",
        "/api/v1/properties/",
        "/api/v1/tenancies/",
        "/api/v1/projects/",
    )
    for path in paths:
        response = call(client, "get", path, org)
        assert response.status_code == 200, (path, response.content)
        assert set(response.json()) == {"count", "next", "previous", "results"}, path
        assert response.json()["count"] == 0, path
        assert response.json()["results"] == [], path
