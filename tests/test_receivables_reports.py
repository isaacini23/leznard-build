from datetime import date
from decimal import Decimal

from django.test import TestCase
from rest_framework.test import APIClient

from apps.access.models import Role, RoleAssignment
from apps.access.services import create_default_roles
from apps.accounting.models import Account
from apps.accounting.services import create_default_chart_of_accounts
from apps.accounts.models import User
from apps.contacts.models import Contact, ContactRole
from apps.core.tenancy import organization_context
from apps.organizations.models import Membership, Organization
from apps.payments.models import Payment, PaymentAllocation
from apps.payments.services import post_payment
from apps.sales.models import PurchaseBill, PurchaseBillLine, SalesInvoice, SalesInvoiceLine
from apps.sales.services import post_purchase_bill, post_sales_invoice


class CustomerSupplierReportAPITests(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Statements Test Ltd", base_currency="NGN")
        self.other_org = Organization.objects.create(name="Other Statements Ltd", base_currency="NGN")
        self.user = User.objects.create_user(email="reports@example.com", password="pass12345!")
        Membership.objects.create(user=self.user, organization=self.org, status=Membership.Status.ACTIVE)
        with organization_context(self.org.pk):
            create_default_roles(self.org)
            RoleAssignment.objects.create(user=self.user, role=Role.objects.get(name="Administrator"))
            create_default_chart_of_accounts(self.org)
            self.customer = Contact.objects.create(display_name="Acme Customer")
            ContactRole.objects.create(contact=self.customer, role=ContactRole.Role.CUSTOMER)
            self.supplier = Contact.objects.create(display_name="Build Supplies")
            ContactRole.objects.create(contact=self.supplier, role=ContactRole.Role.SUPPLIER)
            self.bank = Account.objects.get(account_type=Account.AccountType.BANK)
            self.revenue = Account.objects.get(account_type=Account.AccountType.SALES_REVENUE)
            self.expense = Account.objects.get(account_type=Account.AccountType.OTHER_EXPENSE)
        with organization_context(self.other_org.pk):
            create_default_roles(self.other_org)
            Membership.objects.create(user=self.user, organization=self.other_org, status=Membership.Status.ACTIVE)
            RoleAssignment.objects.create(user=self.user, role=Role.objects.get(name="Administrator"))
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def _invoice(self):
        invoice = SalesInvoice.objects.create(
            customer=self.customer, number="INV-AGE-1",
            document_date=date(2026, 1, 1), due_date=date(2026, 1, 31), currency="NGN",
        )
        SalesInvoiceLine.objects.create(
            invoice=invoice, description="Consultancy", quantity=1, unit_price=1000,
            revenue_account=self.revenue,
        )
        return post_sales_invoice(invoice)

    def _bill(self):
        bill = PurchaseBill.objects.create(
            supplier=self.supplier, number="BILL-AGE-1",
            document_date=date(2026, 1, 1), due_date=date(2026, 1, 31), currency="NGN",
        )
        PurchaseBillLine.objects.create(
            bill=bill, description="Cement", quantity=1, unit_price=500,
            expense_account=self.expense,
        )
        return post_purchase_bill(bill)

    def _payment(self, *, contact, amount, payment_type, invoice=None, bill=None):
        payment = Payment.objects.create(
            payment_type=payment_type, payment_date=date(2026, 2, 10),
            contact=contact, account=self.bank, amount=amount, currency="NGN",
        )
        PaymentAllocation.objects.create(
            payment=payment, sales_invoice=invoice, purchase_bill=bill, amount=amount,
        )
        return post_payment(payment)

    def test_aged_receivables_and_customer_statement_include_posted_allocations(self):
        with organization_context(self.org.pk):
            invoice = self._invoice()
            self._payment(
                contact=self.customer, amount=Decimal("200"),
                payment_type=Payment.Type.CUSTOMER_RECEIPT, invoice=invoice,
            )
        headers = {"HTTP_X_ORGANIZATION_ID": str(self.org.pk)}
        aged = self.client.get(
            "/api/v1/reports/aged-receivables/?as_of=2026-02-28", **headers
        )
        self.assertEqual(aged.status_code, 200)
        row = aged.json()["rows"][0]
        self.assertEqual(row["contact_name"], "Acme Customer")
        self.assertEqual(row["outstanding"], "800.0000")
        self.assertEqual(row["1_30_days"], "800.0000")

        statement = self.client.get(
            f"/api/v1/contacts/{self.customer.pk}/statement/?type=customer&as_of=2026-02-28",
            **headers,
        )
        self.assertEqual(statement.status_code, 200)
        self.assertEqual(statement.json()["closing_balances"], [
            {"currency": "NGN", "balance": "800.0000"}
        ])
        self.assertEqual(len(statement.json()["transactions"]), 2)

    def test_aged_payables_and_supplier_statement_show_positive_amount_owed(self):
        with organization_context(self.org.pk):
            bill = self._bill()
            self._payment(
                contact=self.supplier, amount=Decimal("100"),
                payment_type=Payment.Type.SUPPLIER_PAYMENT, bill=bill,
            )
        headers = {"HTTP_X_ORGANIZATION_ID": str(self.org.pk)}
        aged = self.client.get(
            "/api/v1/reports/aged-payables/?as_of=2026-02-28", **headers
        )
        self.assertEqual(aged.status_code, 200)
        self.assertEqual(aged.json()["rows"][0]["outstanding"], "400.0000")
        statement = self.client.get(
            f"/api/v1/contacts/{self.supplier.pk}/statement/?type=supplier&as_of=2026-02-28",
            **headers,
        )
        self.assertEqual(statement.status_code, 200)
        self.assertEqual(statement.json()["closing_balances"], [
            {"currency": "NGN", "balance": "400.0000"}
        ])

    def test_reports_are_tenant_scoped_and_validate_as_of_date(self):
        with organization_context(self.org.pk):
            self._invoice()
        headers = {"HTTP_X_ORGANIZATION_ID": str(self.other_org.pk)}
        response = self.client.get(
            "/api/v1/reports/aged-receivables/?as_of=not-a-date", **headers
        )
        self.assertEqual(response.status_code, 400)
        response = self.client.get(
            "/api/v1/reports/aged-receivables/?as_of=2026-02-28", **headers
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["rows"], [])
