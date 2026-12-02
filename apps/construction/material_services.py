"""Atomic services for project-site material requests, issues and returns."""
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.core.tenancy import organization_context
from apps.inventory.models import InventoryItem, Store
from apps.inventory.stock_models import StockMovement, StockMovementLine
from apps.organizations.models import Organization
from apps.inventory.stock_services import create_stock_movement, post_stock_movement

from .models import ProjectSite
from .material_models import (
    ProjectSiteStore,
    SiteMaterialFulfilment,
    SiteMaterialFulfilmentLine,
    SiteMaterialRequest,
    SiteMaterialRequestLine,
    SiteMaterialReturn,
    SiteMaterialReturnLine,
)


ZERO = Decimal("0")


def _decimal(value, field="quantity"):
    try:
        result = Decimal(str(value))
    except Exception:
        raise ValidationError({field: "Enter a valid quantity."})
    if not result.is_finite() or result <= ZERO:
        raise ValidationError({field: "Quantity must be a finite number greater than zero."})
    return result


def _request_for_update(request_id):
    request = SiteMaterialRequest.objects.select_for_update().select_related(
        "site", "site__project", "store"
    ).filter(pk=request_id).first()
    if request is None:
        raise ValidationError({"request": "Material request not found."})
    return request


def _issued(line):
    return line.fulfilments.aggregate(total=Sum("quantity"))["total"] or ZERO


def _returned(line):
    return line.returns.aggregate(total=Sum("quantity"))["total"] or ZERO


def _refresh_request_status(request):
    lines = list(request.lines.all())
    if not lines:
        return request
    all_issued = all(
        line.approved_quantity is not None and _issued(line) >= line.approved_quantity
        for line in lines
    )
    any_issued = any(_issued(line) > ZERO for line in lines)
    if all_issued:
        request.status = SiteMaterialRequest.Status.FULFILLED
    elif any_issued:
        request.status = SiteMaterialRequest.Status.PARTIALLY_FULFILLED
    else:
        request.status = SiteMaterialRequest.Status.APPROVED
    request.save(update_fields=["status", "updated_at"])
    return request


@transaction.atomic
def create_material_request(
    organization, *, site, store, requested_by, request_date=None,
    required_date=None, notes="", lines,
):
    if not lines:
        raise ValidationError({"lines": "Add at least one material line."})
    with organization_context(organization.pk):
        if site.status != ProjectSite.Status.ACTIVE:
            raise ValidationError({"site": "Material requests can only be created for active project sites."})
        if not store.is_active or store.store_type != Store.StoreType.PROJECT_SITE:
            raise ValidationError({"store": "Choose an active project-site store."})
        assignment = ProjectSiteStore.objects.filter(
            organization_id=organization.pk, site=site, store=store, is_active=True
        ).first()
        if assignment is None:
            raise ValidationError({"store": "The selected store is not linked to this project site."})
        day = request_date or timezone.localdate()
        request = SiteMaterialRequest.objects.create(
            site=site,
            store=store,
            request_number=f"MR-{day:%Y%m%d}-{timezone.now().strftime('%H%M%S%f')[-8:]}",
            request_date=day,
            required_date=required_date,
            requested_by=requested_by,
            notes=notes,
        )
        seen = set()
        for row in lines:
            item_id = getattr(row["item"], "pk", row["item"])
            item = InventoryItem.objects.filter(pk=item_id, is_active=True).first()
            if item is None:
                raise ValidationError({"item": "Every requested item must be active and belong to this organization."})
            boq_item = row.get("boq_item")
            line_key = (item.pk, boq_item.pk if boq_item else None)
            if line_key in seen:
                raise ValidationError({"lines": "A material and BOQ item combination may appear only once in a request."})
            seen.add(line_key)
            SiteMaterialRequestLine.objects.create(
                request=request,
                item=item,
                boq_item=row.get("boq_item"),
                requested_quantity=_decimal(row["requested_quantity"], "requested_quantity"),
            )
        return request


@transaction.atomic
def update_material_request(
    request_id, *, store=None, request_date=None, required_date=None,
    update_required_date=False, notes=None, update_notes=False, lines=None,
):
    request = _request_for_update(request_id)
    if request.status != SiteMaterialRequest.Status.DRAFT:
        raise ValidationError({"status": "Only draft material requests can be edited."})
    with organization_context(request.organization_id):
        if store is not None:
            assignment = ProjectSiteStore.objects.filter(
                organization_id=request.organization_id, site=request.site,
                store=store, is_active=True,
            ).first()
            if assignment is None:
                raise ValidationError({"store": "The selected store is not linked to this project site."})
            request.store = store
            update_fields = ["store", "updated_at"]
        else:
            update_fields = ["updated_at"]
        if request_date is not None:
            request.request_date = request_date
            update_fields.append("request_date")
        if update_required_date:
            request.required_date = required_date
            update_fields.append("required_date")
        if update_notes:
            request.notes = notes or ""
            update_fields.append("notes")
        request.save(update_fields=update_fields)
        if lines is not None:
            if not lines:
                raise ValidationError({"lines": "A material request must contain at least one line."})
            request.lines.all().delete()
            seen = set()
            for row in lines:
                item_id = getattr(row["item"], "pk", row["item"])
                item = InventoryItem.objects.filter(pk=item_id, is_active=True).first()
                if item is None:
                    raise ValidationError({"item": "Every requested item must be active and belong to this organization."})
                boq_item = row.get("boq_item")
                line_key = (item.pk, getattr(boq_item, "pk", boq_item))
                if line_key in seen:
                    raise ValidationError({"lines": "A material and BOQ item combination may appear only once in a request."})
                seen.add(line_key)
                SiteMaterialRequestLine.objects.create(
                    request=request, item=item, boq_item=boq_item,
                    requested_quantity=_decimal(row["requested_quantity"], "requested_quantity"),
                )
        return request


@transaction.atomic
def submit_material_request(request_id, *, submitted_by):
    request = _request_for_update(request_id)
    if request.status != SiteMaterialRequest.Status.DRAFT:
        raise ValidationError({"status": "Only draft material requests can be submitted."})
    if not request.lines.exists():
        raise ValidationError({"lines": "A material request must contain at least one line."})
    request.status = SiteMaterialRequest.Status.SUBMITTED
    request.submitted_by = submitted_by
    request.submitted_at = timezone.now()
    request.save(update_fields=["status", "submitted_by", "submitted_at", "updated_at"])
    return request


@transaction.atomic
def approve_material_request(request_id, *, approved_by, approved_quantities=None, notes=""):
    request = _request_for_update(request_id)
    if request.status != SiteMaterialRequest.Status.SUBMITTED:
        raise ValidationError({"status": "Only submitted material requests can be approved."})
    with organization_context(request.organization_id):
        lines = list(request.lines.select_for_update().all())
        approved_quantities = approved_quantities or {}
        valid_ids = {str(line.pk) for line in lines}
        unknown = set(approved_quantities) - valid_ids
        if unknown:
            raise ValidationError({"lines": "An approval line does not belong to this request."})
        total_approved = ZERO
        for line in lines:
            raw = approved_quantities.get(str(line.pk), line.requested_quantity)
            try:
                quantity = Decimal(str(raw))
            except Exception:
                raise ValidationError({"approved_quantity": "Enter a valid approved quantity."})
            if not quantity.is_finite() or quantity < ZERO or quantity > line.requested_quantity:
                raise ValidationError({
                    "approved_quantity": f"Approved quantity for {line.item.sku} must be between zero and {line.requested_quantity}."
                })
            line.approved_quantity = quantity
            line.save(update_fields=["approved_quantity", "updated_at"])
            total_approved += quantity
        if total_approved <= ZERO:
            raise ValidationError({"lines": "Approve a positive quantity for at least one material."})
        request.status = SiteMaterialRequest.Status.APPROVED
        request.approved_by = approved_by
        request.approved_at = timezone.now()
        request.decision_notes = notes
        request.save(update_fields=[
            "status", "approved_by", "approved_at", "decision_notes", "updated_at"
        ])
        return request


@transaction.atomic
def reject_material_request(request_id, *, rejected_by, reason):
    request = _request_for_update(request_id)
    if request.status != SiteMaterialRequest.Status.SUBMITTED:
        raise ValidationError({"status": "Only submitted material requests can be rejected."})
    if not reason or not reason.strip():
        raise ValidationError({"reason": "Give a reason for rejecting the material request."})
    request.status = SiteMaterialRequest.Status.REJECTED
    request.rejected_by = rejected_by
    request.rejected_at = timezone.now()
    request.decision_notes = reason.strip()
    request.save(update_fields=[
        "status", "rejected_by", "rejected_at", "decision_notes", "updated_at"
    ])
    return request


@transaction.atomic
def fulfil_material_request(
    request_id, *, fulfilled_by, idempotency_key, fulfilment_date=None,
    reference="", lines,
):
    if not idempotency_key or len(idempotency_key) > 80:
        raise ValidationError({"idempotency_key": "A unique idempotency key (max 80 characters) is required."})
    request = _request_for_update(request_id)
    with organization_context(request.organization_id):
        previous = SiteMaterialFulfilment.objects.filter(
            organization_id=request.organization_id, idempotency_key=idempotency_key
        ).first()
        if previous:
            if previous.request_id != request.pk:
                raise ValidationError({"idempotency_key": "This idempotency key was used for another request."})
            return previous
        if request.status not in (
            SiteMaterialRequest.Status.APPROVED,
            SiteMaterialRequest.Status.PARTIALLY_FULFILLED,
        ):
            raise ValidationError({"status": "Only approved material requests can be fulfilled."})
        if not request.store.is_active:
            raise ValidationError({"store": "The linked site store is inactive and cannot issue materials."})
        if not lines:
            raise ValidationError({"lines": "Add at least one fulfilment line."})
        request_lines = {
            str(line.pk): line
            for line in request.lines.select_for_update().select_related("item").all()
        }
        seen = set()
        movement_lines = []
        fulfilment_rows = []
        for row in lines:
            line_id = str(row["request_line"])
            request_line = request_lines.get(line_id)
            if request_line is None:
                raise ValidationError({"request_line": "A fulfilment line does not belong to this request."})
            if line_id in seen:
                raise ValidationError({"lines": "A request line may appear only once in a fulfilment."})
            seen.add(line_id)
            quantity = _decimal(row["quantity"])
            approved = request_line.approved_quantity or ZERO
            remaining = approved - _issued(request_line)
            if quantity > remaining:
                raise ValidationError({
                    "quantity": f"{request_line.item.sku}: {quantity} exceeds the {remaining} still approved for issue."
                })
            movement_lines.append({
                "item": request_line.item,
                "quantity": quantity,
                "from_store": request.store,
            })
            fulfilment_rows.append((request_line, quantity))
        movement = create_stock_movement(
            Organization.objects.get(pk=request.organization_id),
            movement_type=StockMovement.MovementType.ISSUE,
            movement_date=fulfilment_date or timezone.localdate(),
            created_by=fulfilled_by,
            idempotency_key=f"mat-fulfil:{idempotency_key}",
            reference=reference or f"{request.request_number}-ISS",
            reason=f"Fulfilment of construction material request {request.request_number}",
            lines=movement_lines,
        )
        movement = post_stock_movement(movement, posted_by=fulfilled_by)
        fulfilment = SiteMaterialFulfilment.objects.create(
            request=request,
            idempotency_key=idempotency_key,
            reference=reference,
            stock_movement=movement,
            fulfilled_by=fulfilled_by,
        )
        stock_lines = list(StockMovementLine.objects.filter(movement=movement).order_by("created_at"))
        for (request_line, quantity), stock_line in zip(fulfilment_rows, stock_lines):
            SiteMaterialFulfilmentLine.objects.create(
                fulfilment=fulfilment, request_line=request_line,
                quantity=quantity, stock_movement_line=stock_line,
            )
        _refresh_request_status(request)
        return fulfilment


@transaction.atomic
def return_materials(
    request_id, *, returned_by, idempotency_key, return_date=None,
    reference="", lines,
):
    if not idempotency_key or len(idempotency_key) > 80:
        raise ValidationError({"idempotency_key": "A unique idempotency key (max 80 characters) is required."})
    request = _request_for_update(request_id)
    with organization_context(request.organization_id):
        previous = SiteMaterialReturn.objects.filter(
            organization_id=request.organization_id, idempotency_key=idempotency_key
        ).first()
        if previous:
            if previous.request_id != request.pk:
                raise ValidationError({"idempotency_key": "This idempotency key was used for another request."})
            return previous
        if request.status not in (
            SiteMaterialRequest.Status.APPROVED,
            SiteMaterialRequest.Status.PARTIALLY_FULFILLED,
            SiteMaterialRequest.Status.FULFILLED,
        ):
            raise ValidationError({"status": "Materials can only be returned against an approved request."})
        if not lines:
            raise ValidationError({"lines": "Add at least one return line."})
        request_lines = {
            str(line.pk): line
            for line in request.lines.select_for_update().select_related("item").all()
        }
        seen = set()
        movement_lines = []
        return_rows = []
        for row in lines:
            line_id = str(row["request_line"])
            request_line = request_lines.get(line_id)
            if request_line is None:
                raise ValidationError({"request_line": "A return line does not belong to this request."})
            if line_id in seen:
                raise ValidationError({"lines": "A request line may appear only once in a return."})
            seen.add(line_id)
            quantity = _decimal(row["quantity"])
            returnable = _issued(request_line) - _returned(request_line)
            if quantity > returnable:
                raise ValidationError({
                    "quantity": f"{request_line.item.sku}: {quantity} exceeds the {returnable} currently issued and not yet returned."
                })
            movement_lines.append({
                "item": request_line.item,
                "quantity": quantity,
                "to_store": request.store,
            })
            return_rows.append((request_line, quantity))
        movement = create_stock_movement(
            Organization.objects.get(pk=request.organization_id),
            movement_type=StockMovement.MovementType.RECEIPT,
            movement_date=return_date or timezone.localdate(),
            created_by=returned_by,
            idempotency_key=f"mat-return:{idempotency_key}",
            reference=reference or f"{request.request_number}-RET",
            reason=f"Return against construction material request {request.request_number}",
            lines=movement_lines,
        )
        movement = post_stock_movement(movement, posted_by=returned_by)
        material_return = SiteMaterialReturn.objects.create(
            request=request,
            idempotency_key=idempotency_key,
            reference=reference,
            stock_movement=movement,
            returned_by=returned_by,
        )
        stock_lines = list(StockMovementLine.objects.filter(movement=movement).order_by("created_at"))
        for (request_line, quantity), stock_line in zip(return_rows, stock_lines):
            SiteMaterialReturnLine.objects.create(
                material_return=material_return, request_line=request_line,
                quantity=quantity, stock_movement_line=stock_line,
            )
        return material_return

