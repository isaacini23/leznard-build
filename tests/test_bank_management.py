from datetime import date
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.test import TestCase

from apps.accounting.models import Account, JournalLine
from apps.accounting.services import create_default_chart_of_accounts, create_journal_entry, post_journal_entry
from apps.core.tenancy import organization_context
from apps.organizations.models import Organization
from apps.payments.banking import (
    complete_reconciliation, create_bank_transfer, import_bank_statement,
    match_bank_transaction, record_opening_balance,
)
from apps.payments.models import BankAccount, BankReconciliation, BankTransaction


class BankManagementTests(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Banking Test Ltd", base_currency="NGN")
        with organization_context(self.org.pk):
            create_default_chart_of_accounts(self.org)
            self.bank_ledger = Account.objects.get(account_type=Account.AccountType.BANK)
            self.cash_ledger = Account.objects.get(account_type=Account.AccountType.CASH)
            self.capital = Account.objects.get(account_type=Account.AccountType.OWNER_CAPITAL)
            self.revenue = Account.objects.get(account_type=Account.AccountType.SALES_REVENUE)
            self.bank = BankAccount.objects.create(
                name="Main current account", kind=BankAccount.Kind.BANK,
                bank_name="Test Bank", account_name="Test Company",
                account_number="1234567890", currency="NGN", ledger_account=self.bank_ledger,
            )
            self.cash = BankAccount.objects.create(
                name="Office cash", kind=BankAccount.Kind.CASH,
                currency="NGN", ledger_account=self.cash_ledger,
            )

    def test_opening_balance_posts_once_against_equity(self):
        with organization_context(self.org.pk):
            entry = record_opening_balance(
                self.bank, amount="1000", effective_date=date(2026, 1, 1),
                offset_account=self.capital,
            )
            self.assertEqual(entry.status, entry.Status.POSTED)
            self.assertEqual(
                JournalLine.objects.filter(entry=entry).count(), 2
            )
            with self.assertRaises(ValidationError):
                record_opening_balance(
                    self.bank, amount="1000", effective_date=date(2026, 1, 1),
                    offset_account=self.capital,
                )

    def test_transfer_posts_balanced_journal_between_cash_accounts(self):
        with organization_context(self.org.pk):
            entry = create_bank_transfer(
                source=self.bank, destination=self.cash, amount="250",
                transfer_date=date(2026, 1, 2), reference="TR-001",
            )
            lines = list(JournalLine.objects.filter(entry=entry))
            self.assertEqual(sum((line.debit_amount for line in lines), Decimal("0")), Decimal("250"))
            self.assertEqual(sum((line.credit_amount for line in lines), Decimal("0")), Decimal("250"))

    def test_transfer_rejects_same_account(self):
        with organization_context(self.org.pk):
            with self.assertRaises(ValidationError):
                create_bank_transfer(
                    source=self.bank, destination=self.bank, amount="10",
                    transfer_date=date(2026, 1, 2),
                )

    def test_csv_import_records_valid_rows_and_reports_invalid_rows(self):
        with organization_context(self.org.pk):
            batch, errors = import_bank_statement(
                self.bank,
                csv_text="date,description,amount,reference,id\n2026-01-03,Customer deposit,500,REF-1,EXT-1\ninvalid,Bad date,100,,EXT-2\n",
                filename="jan.csv",
            )
            self.assertEqual(batch.total_rows, 2)
            self.assertEqual(batch.imported_rows, 1)
            self.assertEqual(batch.rejected_rows, 1)
            self.assertEqual(batch.status, batch.Status.PARTIAL)
            self.assertEqual(len(errors), 1)
            tx = BankTransaction.objects.get(statement_import=batch)
            self.assertEqual(tx.amount, Decimal("500"))

    def test_foreign_currency_statement_import_is_rejected_until_fx_is_supported(self):
        with organization_context(self.org.pk):
            foreign_bank = BankAccount.objects.create(
                name="USD operating account", kind=BankAccount.Kind.BANK,
                currency="USD", ledger_account=self.bank_ledger,
            )
            with self.assertRaises(ValidationError):
                import_bank_statement(
                    foreign_bank,
                    csv_text="date,amount\\n2026-01-03,100\\n",
                    filename="usd.csv",
                )

    def test_completed_reconciliation_periods_cannot_overlap(self):
        with organization_context(self.org.pk):
            BankReconciliation.objects.create(
                bank_account=self.bank,
                start_date=date(2026, 1, 1),
                end_date=date(2026, 1, 31),
                statement_closing_balance=Decimal("0"),
                status=BankReconciliation.Status.COMPLETED,
            )
            overlapping = BankReconciliation.objects.create(
                bank_account=self.bank,
                start_date=date(2026, 1, 15),
                end_date=date(2026, 2, 15),
                statement_closing_balance=Decimal("0"),
            )
            with self.assertRaises(ValidationError):
                complete_reconciliation(overlapping)

    def test_duplicate_statement_external_ids_are_rejected(self):
        with organization_context(self.org.pk):
            csv_text = (
                "date,description,amount,id\\n"
                "2026-01-03,First deposit,100,EXT-DUP\\n"
                "2026-01-04,Repeated deposit,200,EXT-DUP\\n"
            )
            batch, errors = import_bank_statement(
                self.bank, csv_text=csv_text, filename="duplicates.csv"
            )
            self.assertEqual(batch.imported_rows, 1)
            self.assertEqual(batch.rejected_rows, 1)
            self.assertEqual(len(errors), 1)
            self.assertEqual(BankTransaction.objects.filter(statement_import=batch).count(), 1)

    def test_matching_and_reconciliation_require_exact_bank_movement(self):
        with organization_context(self.org.pk):
            journal = create_journal_entry(
                self.org, entry_date=date(2026, 1, 4), description="Bank receipt",
                lines=[
                    {"account": self.bank_ledger, "debit": "300", "credit": "0"},
                    {"account": self.revenue, "debit": "0", "credit": "300"},
                ],
            )
            post_journal_entry(journal)
            line = JournalLine.objects.get(entry=journal, account=self.bank_ledger)
            tx = BankTransaction.objects.create(
                bank_account=self.bank, transaction_date=date(2026, 1, 4),
                description="Customer deposit", amount=Decimal("300"),
            )
            match_bank_transaction(tx, line)
            recon = BankReconciliation.objects.create(
                bank_account=self.bank, start_date=date(2026, 1, 1),
                end_date=date(2026, 1, 4), statement_closing_balance=Decimal("300"),
            )
            complete_reconciliation(recon)
            tx.refresh_from_db()
            recon.refresh_from_db()
            self.assertEqual(tx.status, BankTransaction.Status.RECONCILED)
            self.assertEqual(recon.status, BankReconciliation.Status.COMPLETED)
