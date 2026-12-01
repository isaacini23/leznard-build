"""Plain-language project reports: budget against actual, billing, profit and retention."""
from decimal import ROUND_HALF_UP, Decimal

from django.db.models import Sum

from apps.payments.models import Payment, PaymentAllocation
from apps.sales.models import PurchaseBill, SalesInvoice

from .models import BillItem, BudgetLine, Project, ProjectCost, ProjectInvoice, Subcontract, SubcontractClaim, Variation
from .services import _received_on, effective_contract_value, invoiced_to_date

ZERO = Decimal("0")
CENT = Decimal("0.01")


def _m(value):
    return format(Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP), "f")


def _bill_cost(cost):
    bill = cost.purchase_bill
    if bill.status != PurchaseBill.Status.POSTED:
        return ZERO
    return bill.subtotal * bill.exchange_rate


def project_summary(project: Project):
    costs = list(ProjectCost.objects.filter(project=project).select_related("purchase_bill", "budget_line"))
    actual_by_line, pending_by_line = {}, {}
    unallocated, pending_unallocated = ZERO, ZERO
    for cost in costs:
        bill = cost.purchase_bill
        value = _bill_cost(cost)
        pending_value = (bill.subtotal * bill.exchange_rate
                         if bill.status == PurchaseBill.Status.DRAFT else ZERO)
        if cost.budget_line_id:
            actual_by_line[cost.budget_line_id] = actual_by_line.get(cost.budget_line_id, ZERO) + value
            pending_by_line[cost.budget_line_id] = pending_by_line.get(cost.budget_line_id, ZERO) + pending_value
        else:
            unallocated += value
            pending_unallocated += pending_value
    cost_to_date = sum(actual_by_line.values(), ZERO) + unallocated
    pending_costs = sum(pending_by_line.values(), ZERO) + pending_unallocated

    lines, budget_total = [], ZERO
    for line in BudgetLine.objects.filter(project=project):
        actual = actual_by_line.get(line.pk, ZERO)
        pending = pending_by_line.get(line.pk, ZERO)
        budget_total += line.budget_amount
        lines.append({
            "id": str(line.pk), "cost_type": line.cost_type, "description": line.description,
            "budget": _m(line.budget_amount), "actual": _m(actual), "pending": _m(pending),
            "remaining": _m(line.budget_amount - actual - pending),
            "percent_used": _m(actual * 100 / line.budget_amount) if line.budget_amount else "0.00",
            "over_budget": actual > line.budget_amount,
            "over_committed_budget": actual + pending > line.budget_amount,
        })

    effective = effective_contract_value(project)
    invoiced = invoiced_to_date(project)
    billing_committed = sum(
        (l.invoice.subtotal * l.invoice.exchange_rate for l in ProjectInvoice.objects.filter(project=project).select_related("invoice")),
        ZERO,
    )
    draft_billing = sum(
        (l.invoice.subtotal * l.invoice.exchange_rate for l in ProjectInvoice.objects.filter(
            project=project, invoice__status=SalesInvoice.Status.DRAFT
        ).select_related("invoice")),
        ZERO,
    )
    links = list(ProjectInvoice.objects.filter(project=project).select_related("invoice"))
    billed_total = sum((l.invoice.total * l.invoice.exchange_rate for l in links if l.invoice.status == "posted"), ZERO)
    client_retention_held = sum((l.retention_held for l in links if l.invoice.status == "posted"), ZERO)
    received = ZERO
    for alloc in PaymentAllocation.objects.filter(
        sales_invoice__project_invoice__project=project, payment__status=Payment.Status.POSTED
    ).select_related("payment"):
        received += alloc.amount * alloc.payment.exchange_rate

    claims = SubcontractClaim.objects.filter(
        subcontract__project=project, status=SubcontractClaim.Status.CERTIFIED
    )
    retention_held = sum((c.retention_held for c in claims), ZERO)
    active_subcontracts = Subcontract.objects.filter(project=project, status=Subcontract.Status.ACTIVE)
    committed = active_subcontracts.aggregate(t=Sum("contract_sum"))["t"] or ZERO
    claimed = SubcontractClaim.objects.filter(
        subcontract__in=active_subcontracts
    ).exclude(status=SubcontractClaim.Status.CANCELLED).aggregate(t=Sum("gross_amount"))["t"] or ZERO

    return {
        "project_id": str(project.pk), "code": project.code, "name": project.name, "status": project.status,
        "contract": {
            "original_value": _m(project.contract_value),
            "approved_variations": _m(effective - project.contract_value),
            "current_value": _m(effective),
            "billed_to_date": _m(invoiced),
            "draft_billing": _m(draft_billing),
            "billing_committed_to_date": _m(billing_committed),
            "left_to_bill": _m(effective - billing_committed),
            "received_from_client": _m(received),
            "client_owes": _m(max(billed_total - client_retention_held - received, ZERO)),
            "retention_held_by_client": _m(client_retention_held),
        },
        "costs": {
            "budget_total": _m(budget_total),
            "cost_to_date": _m(cost_to_date),
            "pending_costs": _m(pending_costs),
            "unallocated_cost": _m(unallocated),
            "pending_unallocated_cost": _m(pending_unallocated),
            "budget_remaining": _m(budget_total - cost_to_date - pending_costs),
            "subcontracts_committed": _m(committed),
            "subcontracts_claimed": _m(claimed),
            "subcontracts_remaining_commitment": _m(max(committed - claimed, ZERO)),
            "retention_held_from_subcontractors": _m(retention_held),
        },
        "profit": {
            "profit_to_date": _m(invoiced - cost_to_date),
            "expected_margin": _m(effective - max(budget_total, cost_to_date)),
            "expected_margin_percent": _m((effective - max(budget_total, cost_to_date)) * 100 / effective) if effective else "0.00",
        },
        "bill_of_quantities": _boq(project),
        "budget_lines": lines,
        "lines_over_budget": sum(1 for l in lines if l["over_budget"]),
        "lines_over_committed": sum(1 for l in lines if l["over_committed_budget"]),
    }


def _boq(project):
    items = list(BillItem.objects.filter(project=project))
    total = sum((i.amount for i in items), ZERO)
    done = sum((i.value_done for i in items), ZERO)
    return {
        "items": len(items), "total": _m(total), "work_done_to_date": _m(done),
        "percent_complete": _m(done * 100 / total) if total else "0.00",
        "difference_from_contract": _m(total - project.contract_value),
    }
