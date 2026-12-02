"""Customer/supplier statements and aged balance reports.

All balances are reported in the document currency. Different currencies are
kept in separate rows and are never converted or added together here.
"""
from collections import defaultdict
from datetime import date
from decimal import Decimal

from django.db.models import Prefetch
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.drf import require
from apps.contacts.models import Contact
from apps.payments.models import Payment, PaymentAllocation
from apps.sales.models import PurchaseBill, SalesInvoice


ZERO = Decimal("0")
AGE_BUCKETS = ("current", "1_30_days", "31_60_days", "61_90_days", "over_90_days")


def _as_of(request):
    raw = request.query_params.get("as_of")
    if not raw:
        return date.today()
    try:
        parsed = date.fromisoformat(raw)
        if parsed.isoformat() != raw:
            raise ValueError
        return parsed
    except (TypeError, ValueError):
        raise ValidationError({"as_of": "Use an ISO date in YYYY-MM-DD format."})


def _decimal(value):
    return str(value.quantize(Decimal("0.0001")))


def _document_total(document):
    return document.total


def _allocated_by_document(allocations):
    totals = defaultdict(lambda: ZERO)
    for allocation in allocations:
        totals[allocation.sales_invoice_id or allocation.purchase_bill_id] += allocation.amount
    return totals


def _report(kind, as_of, contact_id=None):
    is_receivable = kind == "receivables"
    document_model = SalesInvoice if is_receivable else PurchaseBill
    contact_field = "customer" if is_receivable else "supplier"
    allocation_field = "sales_invoice" if is_receivable else "purchase_bill"

    documents = document_model.objects.filter(
        status=document_model.Status.POSTED,
        document_date__lte=as_of,
    ).select_related(contact_field).prefetch_related("lines")
    if contact_id:
        documents = documents.filter(**{f"{contact_field}_id": contact_id})

    allocations = PaymentAllocation.objects.filter(
        **{f"{allocation_field}__in": documents},
        payment__status=Payment.Status.POSTED,
        payment__payment_date__lte=as_of,
    ).select_related("payment")
    allocated = _allocated_by_document(allocations)

    grouped = {}
    for document in documents:
        contact = getattr(document, contact_field)
        key = (str(contact.pk), document.currency.upper())
        group = grouped.setdefault(key, {
            "contact_id": str(contact.pk),
            "contact_name": contact.display_name,
            "currency": document.currency.upper(),
            "documents": [],
            "total": ZERO,
            "paid": ZERO,
            "outstanding": ZERO,
            **{bucket: ZERO for bucket in AGE_BUCKETS},
        })
        total = _document_total(document)
        paid = min(allocated.get(document.pk, ZERO), total)
        outstanding = max(total - paid, ZERO)
        days_overdue = (as_of - document.due_date).days
        if days_overdue <= 0:
            bucket = "current"
        elif days_overdue <= 30:
            bucket = "1_30_days"
        elif days_overdue <= 60:
            bucket = "31_60_days"
        elif days_overdue <= 90:
            bucket = "61_90_days"
        else:
            bucket = "over_90_days"
        group["total"] += total
        group["paid"] += paid
        group["outstanding"] += outstanding
        group[bucket] += outstanding
        group["documents"].append({
            "document_id": str(document.pk),
            "number": document.number,
            "document_date": document.document_date.isoformat(),
            "due_date": document.due_date.isoformat(),
            "days_overdue": max(days_overdue, 0),
            "total": _decimal(total),
            "paid": _decimal(paid),
            "outstanding": _decimal(outstanding),
        })

    results = []
    for group in grouped.values():
        group["documents"].sort(key=lambda row: (row["document_date"], row["number"]))
        for field in ("total", "paid", "outstanding", *AGE_BUCKETS):
            group[field] = _decimal(group[field])
        results.append(group)
    return sorted(results, key=lambda row: (row["contact_name"].casefold(), row["currency"]))


def _statement(kind, contact, as_of):
    is_receivable = kind == "customer"
    document_model = SalesInvoice if is_receivable else PurchaseBill
    contact_field = "customer" if is_receivable else "supplier"
    allocation_field = "sales_invoice" if is_receivable else "purchase_bill"
    documents = document_model.objects.filter(
        **{contact_field: contact},
        status=document_model.Status.POSTED,
        document_date__lte=as_of,
    ).prefetch_related("lines")
    allocations = PaymentAllocation.objects.filter(
        **{f"{allocation_field}__in": documents},
        payment__status=Payment.Status.POSTED,
        payment__payment_date__lte=as_of,
    ).select_related("payment", allocation_field)

    events = []
    for document in documents:
        events.append({
            "date": document.document_date,
            "type": "invoice" if is_receivable else "bill",
            "reference": document.number,
            "description": "Sales invoice" if is_receivable else "Supplier bill",
            "currency": document.currency.upper(),
            "debit": document.total if is_receivable else ZERO,
            "credit": ZERO if is_receivable else document.total,
        })
    for allocation in allocations:
        payment = allocation.payment
        events.append({
            "date": payment.payment_date,
            "type": "receipt" if is_receivable else "payment",
            "reference": payment.reference or str(payment.pk),
            "description": "Customer receipt" if is_receivable else "Supplier payment",
            "currency": payment.currency.upper(),
            "debit": ZERO if is_receivable else allocation.amount,
            "credit": allocation.amount if is_receivable else ZERO,
        })
    events.sort(key=lambda row: (row["date"], row["reference"], row["type"]))

    balances = defaultdict(lambda: ZERO)
    rows = []
    for event in events:
        currency = event["currency"]
        movement = event["debit"] - event["credit"] if is_receivable else event["credit"] - event["debit"]
        balances[currency] += movement
        rows.append({
            "date": event["date"].isoformat(),
            "type": event["type"],
            "reference": event["reference"],
            "description": event["description"],
            "currency": currency,
            "debit": _decimal(event["debit"]),
            "credit": _decimal(event["credit"]),
            "balance": _decimal(balances[currency]),
        })
    return {
        "contact_id": str(contact.pk),
        "contact_name": contact.display_name,
        "statement_type": kind,
        "as_of": as_of.isoformat(),
        "closing_balances": [
            {"currency": currency, "balance": _decimal(balance)}
            for currency, balance in sorted(balances.items())
        ],
        "transactions": rows,
    }


class AgedBalancesView(APIView):
    permission_classes = [IsAuthenticated, require("reports.report.view")]
    kind = None

    def get(self, request):
        as_of = _as_of(request)
        return Response({
            "as_of": as_of.isoformat(),
            "basis": "posted_documents_and_posted_allocations",
            "currency_basis": "document_currency_separate",
            "rows": _report(self.kind, as_of),
        })


class AgedReceivablesView(AgedBalancesView):
    kind = "receivables"


class AgedPayablesView(AgedBalancesView):
    kind = "payables"


class ContactStatementView(APIView):
    permission_classes = [IsAuthenticated, require("reports.report.view")]

    def get(self, request, contact_id):
        kind = request.query_params.get("type", "customer")
        if kind not in ("customer", "supplier"):
            raise ValidationError({"type": "Choose customer or supplier."})
        as_of = _as_of(request)
        contact = Contact.objects.filter(pk=contact_id).first()
        if contact is None:
            return Response(status=404)
        return Response(_statement(kind, contact, as_of))
