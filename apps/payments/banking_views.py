from datetime import date
from decimal import Decimal

from django.db.models import Sum

from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.services import has_permission
from apps.api.pagination import paginate_data, paginate_queryset
from apps.accounting.models import Account, JournalLine
from apps.core.tenancy import get_current_org_id
from .models import BankAccount, BankReconciliation, BankTransaction
from .banking import (
    complete_reconciliation, create_bank_transfer, import_bank_statement, preview_bank_statement,
    match_bank_transaction, record_opening_balance,
)


def _failure(exc):
    details = getattr(exc, "message_dict", None) or getattr(exc, "messages", [str(exc)])
    return Response({"error": {"details": details}}, status=400)


def _date(value, field):
    try:
        parsed = date.fromisoformat(value)
        if parsed.isoformat() != value:
            raise ValueError
        return parsed
    except (TypeError, ValueError):
        raise DjangoValidationError({field: "Use an ISO date in YYYY-MM-DD format."})


def _bank_account_payload(account):
    return {
        "id": str(account.pk), "name": account.name, "kind": account.kind,
        "bank_name": account.bank_name, "account_name": account.account_name,
        "account_number": account.account_number, "currency": account.currency,
        "ledger_account_id": str(account.ledger_account_id),
        "ledger_account_code": account.ledger_account.code,
        "ledger_account_name": account.ledger_account.name,
        "is_active": account.is_active,
    }


class BankAccountBalancesView(APIView):
    """Return ledger-backed balances and unreconciled statement counts per facility."""
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not has_permission(request.user, "banking.account.view", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        rows = BankAccount.objects.select_related(
            "organization", "ledger_account"
        ).order_by("name")
        results = []
        for account in rows:
            totals = JournalLine.objects.filter(
                account_id=account.ledger_account_id,
                entry__status="posted",
            ).aggregate(
                debit=Sum("base_debit_amount"),
                credit=Sum("base_credit_amount"),
            )
            balance = (totals["debit"] or Decimal("0")) - (totals["credit"] or Decimal("0"))
            results.append({
                **_bank_account_payload(account),
                "ledger_balance_base_currency": str(balance),
                "base_currency": account.organization.base_currency.upper(),
                "unmatched_statement_transactions": BankTransaction.objects.filter(
                    bank_account=account,
                    status=BankTransaction.Status.UNMATCHED,
                ).count(),
                "matched_not_reconciled_transactions": BankTransaction.objects.filter(
                    bank_account=account,
                    status=BankTransaction.Status.MATCHED,
                ).count(),
                "draft_reconciliations": BankReconciliation.objects.filter(
                    bank_account=account,
                    status=BankReconciliation.Status.DRAFT,
                ).count(),
            })
        return Response(results)


class BankAccountListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not has_permission(request.user, "banking.account.view", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        rows = BankAccount.objects.select_related("ledger_account").order_by("name")
        return paginate_data(request, rows, _bank_account_payload)

    def post(self, request):
        if not has_permission(request.user, "banking.account.manage", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        data = request.data
        try:
            ledger = Account.objects.get(pk=data.get("ledger_account_id"))
            account = BankAccount.objects.create(
                name=(data.get("name") or "").strip(), kind=data.get("kind", "bank"),
                bank_name=(data.get("bank_name") or "").strip(),
                account_name=(data.get("account_name") or "").strip(),
                account_number=(data.get("account_number") or "").strip(),
                currency=(data.get("currency") or "").upper(),
                ledger_account=ledger, is_active=data.get("is_active", True),
            )
        except (Account.DoesNotExist, DjangoValidationError, TypeError) as exc:
            if isinstance(exc, DjangoValidationError):
                return _failure(exc)
            return Response({"detail": "Provide a valid ledger_account_id and account details."}, status=400)
        return Response(_bank_account_payload(account), status=201)


class BankAccountDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        if not has_permission(request.user, "banking.account.manage", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        account = get_object_or_404(BankAccount.objects.select_related("ledger_account"), pk=pk)
        for field in ("name", "bank_name", "account_name", "account_number", "is_active"):
            if field in request.data:
                setattr(account, field, request.data[field])
        try:
            account.save()
        except DjangoValidationError as exc:
            return _failure(exc)
        return Response(_bank_account_payload(account))


class BankOpeningBalanceView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not has_permission(request.user, "banking.account.manage", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        account = get_object_or_404(BankAccount.objects, pk=pk)
        try:
            offset = Account.objects.get(pk=request.data.get("offset_account_id"))
            entry = record_opening_balance(
                account, amount=request.data.get("amount"),
                effective_date=_date(request.data.get("effective_date"), "effective_date"),
                offset_account=offset, posted_by=request.user,
            )
        except (Account.DoesNotExist, DjangoValidationError) as exc:
            if isinstance(exc, DjangoValidationError):
                return _failure(exc)
            return Response({"detail": "Opening-balance offset account was not found."}, status=400)
        return Response({"journal_entry_id": str(entry.pk) if entry else None}, status=201)


class BankTransferView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not has_permission(request.user, "banking.transfer.manage", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        try:
            source = BankAccount.objects.get(pk=request.data.get("source_account_id"))
            destination = BankAccount.objects.get(pk=request.data.get("destination_account_id"))
            entry = create_bank_transfer(
                source=source, destination=destination, amount=request.data.get("amount"),
                transfer_date=_date(request.data.get("transfer_date"), "transfer_date"),
                reference=request.data.get("reference", ""),
                description=request.data.get("description", ""), posted_by=request.user,
            )
        except (BankAccount.DoesNotExist, DjangoValidationError) as exc:
            if isinstance(exc, DjangoValidationError):
                return _failure(exc)
            return Response({"detail": "Source or destination account was not found."}, status=400)
        return Response({"journal_entry_id": str(entry.pk), "status": entry.status}, status=201)


class BankTransactionListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not has_permission(request.user, "banking.reconciliation.view", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        rows = BankTransaction.objects.select_related("bank_account", "matched_journal_line").all()
        account_id = request.query_params.get("bank_account")
        state = request.query_params.get("status")
        if account_id:
            rows = rows.filter(bank_account_id=account_id)
        if state:
            rows = rows.filter(status=state)
        return paginate_data(request, rows, lambda row: {
            "id": str(row.pk), "bank_account_id": str(row.bank_account_id),
            "date": row.transaction_date, "description": row.description,
            "reference": row.reference, "amount": str(row.amount),
            "status": row.status,
            "matched_journal_line_id": str(row.matched_journal_line_id) if row.matched_journal_line_id else None,
        })


class BankStatementImportView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not has_permission(request.user, "banking.statement.import", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        account = get_object_or_404(BankAccount.objects, pk=request.data.get("bank_account_id"))
        try:
            csv_text = request.data.get("csv_text", "")
            if str(request.data.get("preview", "")).lower() in ("1", "true", "yes"):
                preview = preview_bank_statement(csv_text=csv_text)
                return Response(preview)
            batch, errors = import_bank_statement(
                account, csv_text=csv_text,
                filename=request.data.get("filename", "statement.csv"),
                imported_by=request.user,
            )
        except DjangoValidationError as exc:
            return _failure(exc)
        return Response({
            "id": str(batch.pk), "status": batch.status,
            "total_rows": batch.total_rows, "imported_rows": batch.imported_rows,
            "rejected_rows": batch.rejected_rows, "errors": errors,
        }, status=201)


class BankTransactionMatchView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not has_permission(request.user, "banking.reconciliation.manage", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        transaction = get_object_or_404(BankTransaction.objects, pk=pk)
        line = get_object_or_404(JournalLine.objects, pk=request.data.get("journal_line_id"))
        try:
            matched = match_bank_transaction(transaction, line)
        except DjangoValidationError as exc:
            return _failure(exc)
        return Response({"id": str(matched.pk), "status": matched.status})


class BankReconciliationListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not has_permission(request.user, "banking.reconciliation.view", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        rows = BankReconciliation.objects.select_related("bank_account").all()
        return paginate_data(request, rows, lambda row: {
            "id": str(row.pk), "bank_account_id": str(row.bank_account_id),
            "bank_account_name": row.bank_account.name,
            "start_date": row.start_date, "end_date": row.end_date,
            "statement_closing_balance": str(row.statement_closing_balance),
            "status": row.status,
        })

    def post(self, request):
        if not has_permission(request.user, "banking.reconciliation.manage", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        account = get_object_or_404(BankAccount.objects, pk=request.data.get("bank_account_id"))
        try:
            recon = BankReconciliation.objects.create(
                bank_account=account,
                start_date=_date(request.data.get("start_date"), "start_date"),
                end_date=_date(request.data.get("end_date"), "end_date"),
                statement_closing_balance=Decimal(str(request.data.get("statement_closing_balance"))),
            )
        except (DjangoValidationError, ValueError, TypeError) as exc:
            if isinstance(exc, DjangoValidationError):
                return _failure(exc)
            return Response({"detail": "Provide a valid statement closing balance."}, status=400)
        return Response({"id": str(recon.pk), "status": recon.status}, status=201)


class BankReconciliationCompleteView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not has_permission(request.user, "banking.reconciliation.manage", get_current_org_id()):
            return Response({"detail": "Permission denied."}, status=403)
        recon = get_object_or_404(BankReconciliation.objects, pk=pk)
        try:
            completed = complete_reconciliation(recon, completed_by=request.user)
        except DjangoValidationError as exc:
            return _failure(exc)
        return Response({"id": str(completed.pk), "status": completed.status})
