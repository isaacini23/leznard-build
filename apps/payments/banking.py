import csv
import io
from datetime import date
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.accounting.models import Account, JournalEntry, JournalLine
from apps.accounting.services import create_journal_entry, post_journal_entry
from apps.core.tenancy import organization_context
from .models import (
    BankAccount, BankReconciliation, BankReconciliationItem,
    BankStatementImport, BankTransaction,
)


def _decimal(value, field):
    try:
        amount = Decimal(str(value).replace(",", "").strip())
    except (InvalidOperation, AttributeError):
        raise ValidationError({field: "Enter a valid decimal amount."})
    if not amount.is_finite():
        raise ValidationError({field: "Amount must be finite."})
    return amount


@transaction.atomic
def record_opening_balance(bank_account, *, amount, effective_date, offset_account, posted_by=None):
    """Post a bank/cash opening balance against a nominated equity/clearing account."""
    amount = _decimal(amount, "amount")
    if amount < 0:
        raise ValidationError({"amount": "Opening balance cannot be negative."})
    if amount == 0:
        return None
    with organization_context(bank_account.organization_id):
        locked = BankAccount.unscoped.select_for_update().select_related(
            "organization", "ledger_account"
        ).get(pk=bank_account.pk)
        if JournalLine.unscoped.filter(
            organization_id=locked.organization_id,
            account=locked.ledger_account,
            entry__reference=f"OPEN-{str(locked.pk)[:12]}",
            entry__status__in=(JournalEntry.Status.POSTED, JournalEntry.Status.REVERSED),
        ).exists():
            raise ValidationError("An opening balance has already been posted for this account.")
        if offset_account.organization_id != locked.organization_id:
            raise ValidationError({"offset_account": "Offset account must belong to this company."})
        if offset_account.category not in (Account.Category.EQUITY, Account.Category.LIABILITY):
            raise ValidationError({"offset_account": "Choose an opening-balance equity or liability account."})
        if locked.currency != locked.organization.base_currency.upper():
            raise ValidationError("Foreign-currency opening balances require a supported exchange-rate workflow.")
        entry = create_journal_entry(
            locked.organization, entry_date=effective_date,
            description=f"Opening balance: {locked.name}",
            reference=f"OPEN-{str(locked.pk)[:12]}",
            lines=[
                {"account": locked.ledger_account, "debit": amount, "credit": 0},
                {"account": offset_account, "debit": 0, "credit": amount},
            ],
        )
        entry = post_journal_entry(entry, posted_by=posted_by)
        return entry


@transaction.atomic
def create_bank_transfer(*, source, destination, amount, transfer_date, reference="", description="", posted_by=None):
    amount = _decimal(amount, "amount")
    if amount <= 0:
        raise ValidationError({"amount": "Transfer amount must be greater than zero."})
    if source.pk == destination.pk:
        raise ValidationError("Choose two different cash or bank accounts.")
    if source.organization_id != destination.organization_id:
        raise ValidationError("Both accounts must belong to the same company.")
    with organization_context(source.organization_id):
        accounts = {
            str(row.pk): row for row in BankAccount.unscoped.select_for_update()
            .select_related("organization", "ledger_account")
            .filter(pk__in=[source.pk, destination.pk])
        }
        source = accounts.get(str(source.pk))
        destination = accounts.get(str(destination.pk))
        if not source or not destination or not source.is_active or not destination.is_active:
            raise ValidationError("Both transfer accounts must be active.")
        if source.currency != destination.currency:
            raise ValidationError("Transfers between different currencies are not supported in this workflow.")
        if source.currency != source.organization.base_currency.upper():
            raise ValidationError("Foreign-currency transfers require a supported exchange-rate workflow.")
        entry = create_journal_entry(
            source.organization, entry_date=transfer_date,
            description=description or f"Transfer from {source.name} to {destination.name}",
            reference=reference[:50],
            lines=[
                {"account": destination.ledger_account, "debit": amount, "credit": 0,
                 "description": f"Transfer received from {source.name}"},
                {"account": source.ledger_account, "debit": 0, "credit": amount,
                 "description": f"Transfer sent to {destination.name}"},
            ],
        )
        return post_journal_entry(entry, posted_by=posted_by)


def preview_bank_statement(*, csv_text):
    """Validate a CSV without writing statement rows to the database."""
    reader = csv.DictReader(io.StringIO(csv_text.lstrip("\\ufeff")))
    required = {"date", "amount"}
    if not reader.fieldnames or not required.issubset({h.strip().lower() for h in reader.fieldnames}):
        raise ValidationError("CSV must contain date and amount columns; description, reference and id are optional.")
    normalized = {h.strip().lower(): h for h in reader.fieldnames}
    rows, errors = [], []
    for row_number, row in enumerate(reader, start=2):
        if not any((value or "").strip() for value in row.values()):
            continue
        try:
            tx_date = date.fromisoformat((row.get(normalized["date"]) or "").strip())
            amount = _decimal(row.get(normalized["amount"]), "amount")
            if amount == 0:
                raise ValidationError("Amount cannot be zero.")
            rows.append({
                "date": tx_date.isoformat(), "amount": str(amount),
                "description": (row.get(normalized.get("description"), "") or "").strip()[:255],
                "reference": (row.get(normalized.get("reference"), "") or "").strip()[:120],
                "external_id": (row.get(normalized.get("id"), "") or "").strip()[:160],
            })
        except (ValueError, ValidationError) as exc:
            errors.append({"row": row_number, "error": str(exc)})
    return {"total_rows": len(rows) + len(errors), "valid_rows": rows, "errors": errors}


@transaction.atomic
def import_bank_statement(bank_account, *, csv_text, filename, imported_by=None):
    """Import CSV rows with columns date, description, amount; optional reference/id."""
    with organization_context(bank_account.organization_id):
        account = BankAccount.unscoped.select_for_update().select_related("organization").get(pk=bank_account.pk)
        if account.currency != account.organization.base_currency.upper():
            raise ValidationError("Foreign-currency statement imports require a supported exchange-rate workflow.")
        reader = csv.DictReader(io.StringIO(csv_text.lstrip("\ufeff")))
        required = {"date", "amount"}
        if not reader.fieldnames or not required.issubset({h.strip().lower() for h in reader.fieldnames}):
            raise ValidationError("CSV must contain date and amount columns; description, reference and id are optional.")
        normalized = {h.strip().lower(): h for h in reader.fieldnames}
        batch = BankStatementImport.objects.create(
            bank_account=account, filename=filename[:255], imported_by=imported_by
        )
        imported = rejected = total = 0
        errors = []
        for row_number, row in enumerate(reader, start=2):
            if not any((value or "").strip() for value in row.values()):
                continue
            total += 1
            try:
                tx_date = date.fromisoformat((row.get(normalized["date"]) or "").strip())
                amount = _decimal(row.get(normalized["amount"]), "amount")
                if amount == 0:
                    raise ValidationError("Amount cannot be zero.")
                external_id = (row.get(normalized.get("id"), "") or "").strip()[:160]
                reference = (row.get(normalized.get("reference"), "") or "").strip()[:120]
                description = (row.get(normalized.get("description"), "") or "").strip()[:255]
                if external_id and BankTransaction.unscoped.filter(
                    organization_id=account.organization_id, bank_account=account, external_id=external_id
                ).exists():
                    raise ValidationError("Duplicate external transaction ID.")
                BankTransaction.objects.create(
                    bank_account=account, statement_import=batch, transaction_date=tx_date,
                    amount=amount, external_id=external_id, reference=reference,
                    description=description,
                )
                imported += 1
            except (ValueError, ValidationError) as exc:
                rejected += 1
                errors.append({"row": row_number, "error": str(exc)})
        batch.total_rows = total
        batch.imported_rows = imported
        batch.rejected_rows = rejected
        batch.status = BankStatementImport.Status.PARTIAL if rejected else BankStatementImport.Status.IMPORTED
        batch.save(update_fields=["total_rows", "imported_rows", "rejected_rows", "status", "updated_at"])
        return batch, errors


@transaction.atomic
def match_bank_transaction(transaction_record, journal_line):
    with organization_context(transaction_record.organization_id):
        tx = BankTransaction.unscoped.select_for_update().select_related("bank_account").get(pk=transaction_record.pk)
        line = JournalLine.unscoped.select_for_update().select_related("entry", "account").get(pk=journal_line.pk)
        if tx.organization_id != line.organization_id or line.account_id != tx.bank_account.ledger_account_id:
            raise ValidationError("Ledger line must belong to this company and the selected bank ledger account.")
        if tx.bank_account.currency != tx.bank_account.organization.base_currency.upper():
            raise ValidationError("Foreign-currency matching requires a supported exchange-rate workflow.")
        if line.entry.status != JournalEntry.Status.POSTED:
            raise ValidationError("Only currently posted ledger entries can be matched; reversed entries must not be reconciled.")
        if line.entry.entry_date != tx.transaction_date:
            raise ValidationError("The bank and ledger transaction dates must match.")
        ledger_amount = line.base_debit_amount - line.base_credit_amount
        if ledger_amount != tx.amount:
            raise ValidationError("The bank amount does not match the ledger movement.")
        if tx.status in (BankTransaction.Status.RECONCILED, BankTransaction.Status.IGNORED):
            raise ValidationError("This bank transaction can no longer be matched.")
        if BankTransaction.unscoped.filter(
            matched_journal_line=line, status__in=(BankTransaction.Status.MATCHED, BankTransaction.Status.RECONCILED)
        ).exclude(pk=tx.pk).exists():
            raise ValidationError("This ledger line is already matched to another bank transaction.")
        tx.matched_journal_line = line
        tx.status = BankTransaction.Status.MATCHED
        tx.save()
        return tx


@transaction.atomic
def complete_reconciliation(reconciliation, *, completed_by=None):
    with organization_context(reconciliation.organization_id):
        recon = BankReconciliation.unscoped.select_for_update().select_related(
            "bank_account", "bank_account__ledger_account"
        ).get(pk=reconciliation.pk)
        if recon.status != BankReconciliation.Status.DRAFT:
            raise ValidationError("Only draft reconciliations can be completed.")
        overlapping = BankReconciliation.unscoped.filter(
            organization_id=recon.organization_id,
            bank_account=recon.bank_account,
            status=BankReconciliation.Status.COMPLETED,
            start_date__lte=recon.end_date,
            end_date__gte=recon.start_date,
        ).exclude(pk=recon.pk).exists()
        if overlapping:
            raise ValidationError({
                "period": "This date range overlaps an already completed reconciliation for this account."
            })
        transactions = list(BankTransaction.unscoped.select_for_update().filter(
            organization_id=recon.organization_id, bank_account=recon.bank_account,
            transaction_date__gte=recon.start_date, transaction_date__lte=recon.end_date,
            status__in=(BankTransaction.Status.UNMATCHED, BankTransaction.Status.MATCHED),
        ))
        unmatched = [tx for tx in transactions if tx.status != BankTransaction.Status.MATCHED]
        if unmatched:
            raise ValidationError({"transactions": f"{len(unmatched)} statement transaction(s) remain unmatched."})
        totals = JournalLine.unscoped.filter(
            organization_id=recon.organization_id,
            account=recon.bank_account.ledger_account,
            entry__status__in=(JournalEntry.Status.POSTED, JournalEntry.Status.REVERSED),
            entry__entry_date__lte=recon.end_date,
        ).aggregate(debit=Sum("base_debit_amount"), credit=Sum("base_credit_amount"))
        ledger_balance = (totals["debit"] or Decimal("0")) - (totals["credit"] or Decimal("0"))
        if recon.statement_closing_balance != ledger_balance:
            raise ValidationError({
                "statement_closing_balance": (
                    f"Statement balance {recon.statement_closing_balance} does not match "
                    f"the ledger balance {ledger_balance}."
                )
            })
        for tx in transactions:
            BankReconciliationItem.objects.create(reconciliation=recon, transaction=tx)
            tx.status = BankTransaction.Status.RECONCILED
            tx.save(update_fields=["status", "updated_at"])
        recon.status = BankReconciliation.Status.COMPLETED
        recon.completed_at = timezone.now()
        recon.completed_by = completed_by
        recon.save(update_fields=["status", "completed_at", "completed_by", "updated_at"])
        return recon
