from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.core.tenancy import organization_context

from .models import (
    InventoryItem, StockCount, StockCountLine, StockLedgerEntry, StockMovement,
    StockMovementLine, StockReservation, Store,
)


def stock_balance(item, store):
    # RLS is enforced by PostgreSQL as well as the Django tenant manager.
    # Establish the item's tenant context before querying the ledger.
    with organization_context(item.organization_id):
        total = StockLedgerEntry.unscoped.filter(
            organization_id=item.organization_id, item=item, store=store
        ).aggregate(total=Sum("quantity_delta"))["total"]
    return total or Decimal("0")


def reserved_quantity(item, store, *, exclude_reservation=None):
    with organization_context(item.organization_id):
        rows = StockReservation.unscoped.filter(
            organization_id=item.organization_id,
            item=item,
            store=store,
            status=StockReservation.Status.ACTIVE,
        )
        if exclude_reservation:
            rows = rows.exclude(pk=exclude_reservation)
        total = rows.aggregate(total=Sum("quantity"))["total"]
    return total or Decimal("0")


def available_quantity(item, store):
    return stock_balance(item, store) - reserved_quantity(item, store)


@transaction.atomic
def create_stock_movement(organization, *, movement_type, movement_date, created_by,
                          idempotency_key, reference="", reason="", notes="", lines):
    if not idempotency_key or len(idempotency_key) > 100:
        raise ValidationError({"idempotency_key": "A unique idempotency key (max 100 characters) is required."})
    with organization_context(organization.pk):
        existing = StockMovement.objects.filter(idempotency_key=idempotency_key).first()
        if existing:
            return existing
        movement = StockMovement.objects.create(
            movement_type=movement_type, movement_date=movement_date,
            created_by=created_by, idempotency_key=idempotency_key,
            reference=reference, reason=reason, notes=notes,
        )
        for data in lines:
            StockMovementLine.objects.create(movement=movement, **data)
        return movement


@transaction.atomic
def post_stock_movement(movement, *, posted_by):
    with organization_context(movement.organization_id):
        locked = StockMovement.unscoped.select_for_update(of=("self",)).get(pk=movement.pk)
        if locked.status != StockMovement.Status.DRAFT:
            raise ValidationError("Only draft stock movements can be posted.")
        lines = list(StockMovementLine.unscoped.select_for_update(of=("self",)).select_related(
            "item", "from_store", "to_store", "from_location", "to_location"
        ).filter(movement=locked))
        if not lines:
            raise ValidationError("A stock movement must contain at least one line.")

        # Lock store rows in stable order to serialize competing issues/transfers.
        store_ids = sorted({str(sid) for line in lines for sid in (line.from_store_id, line.to_store_id) if sid})
        list(Store.unscoped.select_for_update().filter(pk__in=store_ids).order_by("pk"))
        outgoing_totals = {}
        for line in lines:
            kind = locked.movement_type
            is_outgoing = (
                kind in (StockMovement.MovementType.ISSUE, StockMovement.MovementType.TRANSFER)
                or (kind == StockMovement.MovementType.ADJUSTMENT
                    and line.adjustment_direction == StockMovementLine.AdjustmentDirection.DECREASE)
            )
            if is_outgoing:
                key = (line.item_id, line.from_store_id)
                outgoing_totals[key] = outgoing_totals.get(key, Decimal("0")) + line.quantity
        for (item_id, store_id), required in outgoing_totals.items():
            item = InventoryItem.unscoped.get(pk=item_id)
            source = Store.unscoped.get(pk=store_id)
            balance = stock_balance(item, source)
            reserved = reserved_quantity(item, source)
            if balance - reserved < required:
                raise ValidationError({
                    "quantity": f"Insufficient available stock for {item.sku} in {source.code}; "
                    f"required {required}, available {balance - reserved}."
                })

        ledger_rows = []
        for line in lines:
            kind = locked.movement_type
            if kind in (StockMovement.MovementType.ISSUE, StockMovement.MovementType.TRANSFER) or (
                kind == StockMovement.MovementType.ADJUSTMENT
                and line.adjustment_direction == StockMovementLine.AdjustmentDirection.DECREASE
            ):
                source = line.from_store
                ledger_rows.append(StockLedgerEntry(
                    organization_id=locked.organization_id, movement_line=line, item=line.item, store=source,
                    location=line.from_location, quantity_delta=-line.quantity,
                ))
            if kind in (StockMovement.MovementType.RECEIPT, StockMovement.MovementType.TRANSFER) or (
                kind == StockMovement.MovementType.ADJUSTMENT
                and line.adjustment_direction == StockMovementLine.AdjustmentDirection.INCREASE
            ):
                destination = line.to_store or line.from_store
                location = line.to_location or line.from_location
                ledger_rows.append(StockLedgerEntry(
                    organization_id=locked.organization_id, movement_line=line, item=line.item, store=destination,
                    location=location, quantity_delta=line.quantity,
                ))
        StockLedgerEntry.objects.bulk_create(ledger_rows)
        locked.status = StockMovement.Status.POSTED
        locked.posted_by = posted_by
        locked.posted_at = timezone.now()
        locked.save(update_fields=["status", "posted_by", "posted_at", "updated_at"])
        return locked


@transaction.atomic
def reserve_stock(organization, *, item, store, quantity, reference, reserved_by):
    quantity = Decimal(str(quantity))
    if quantity <= 0:
        raise ValidationError({"quantity": "Reservation quantity must be greater than zero."})
    with organization_context(organization.pk):
        Store.unscoped.select_for_update().get(pk=store.pk)
        balance = stock_balance(item, store)
        reserved = reserved_quantity(item, store)
        if balance - reserved < quantity:
            raise ValidationError({"quantity": "Insufficient available stock to reserve."})
        return StockReservation.objects.create(
            item=item, store=store, quantity=quantity,
            reference=reference, reserved_by=reserved_by,
        )


@transaction.atomic
def change_reservation_status(reservation, *, status):
    with organization_context(reservation.organization_id):
        locked = StockReservation.unscoped.select_for_update().get(pk=reservation.pk)
        if locked.status != StockReservation.Status.ACTIVE:
            raise ValidationError("Only active reservations can be released, cancelled or fulfilled.")
        if status not in (
            StockReservation.Status.RELEASED,
            StockReservation.Status.CANCELLED,
            StockReservation.Status.FULFILLED,
        ):
            raise ValidationError("Invalid reservation transition.")
        locked.status = status
        locked.released_at = timezone.now()
        locked.save(update_fields=["status", "released_at", "updated_at"])
        return locked



@transaction.atomic
def create_stock_count(organization, *, store, count_date, reference, created_by, lines):
    with organization_context(organization.pk):
        Store.unscoped.select_for_update().get(pk=store.pk)
        count = StockCount.objects.create(
            store=store, count_date=count_date, reference=reference,
            created_by=created_by,
        )
        seen = set()
        for row in lines:
            item = InventoryItem.objects.filter(pk=row["item"], is_active=True).first()
            if item is None:
                raise ValidationError({"item": "Every counted item must be active and belong to this organization."})
            if item.pk in seen:
                raise ValidationError({"lines": "An item may appear only once in a stock count."})
            seen.add(item.pk)
            StockCountLine.objects.create(
                stock_count=count, item=item,
                system_quantity=stock_balance(item, store),
                counted_quantity=Decimal(str(row["counted_quantity"])),
            )
        return count


@transaction.atomic
def post_stock_count(stock_count, *, posted_by):
    with organization_context(stock_count.organization_id):
        locked = StockCount.objects.select_for_update().get(pk=stock_count.pk)
        if locked.status != StockCount.Status.DRAFT:
            raise ValidationError("Only draft stock counts can be posted.")
        Store.unscoped.select_for_update().get(pk=locked.store_id)
        lines = list(StockCountLine.objects.select_for_update().select_related("item").filter(stock_count=locked))
        if not lines:
            raise ValidationError("A stock count must contain at least one counted item.")
        adjustments = []
        for line in lines:
            current = stock_balance(line.item, locked.store)
            if current != line.system_quantity:
                raise ValidationError({
                    "stock_count": f"Stock for {line.item.sku} changed after the count began. Start a new count."
                })
            variance = line.counted_quantity - line.system_quantity
            if variance > 0:
                adjustments.append({
                    "item": line.item, "quantity": variance,
                    "to_store": locked.store,
                    "adjustment_direction": StockMovementLine.AdjustmentDirection.INCREASE,
                })
            elif variance < 0:
                adjustments.append({
                    "item": line.item, "quantity": -variance,
                    "from_store": locked.store,
                    "adjustment_direction": StockMovementLine.AdjustmentDirection.DECREASE,
                })
        movement = None
        if adjustments:
            movement = create_stock_movement(
                locked.organization, movement_type=StockMovement.MovementType.ADJUSTMENT,
                movement_date=locked.count_date, created_by=posted_by,
                idempotency_key=f"stock-count:{locked.pk}",
                reference=locked.reference, reason="Stock count variance",
                lines=adjustments,
            )
            movement = post_stock_movement(movement, posted_by=posted_by)
        locked.status = StockCount.Status.POSTED
        locked.posted_by = posted_by
        locked.posted_at = timezone.now()
        locked.adjustment_movement = movement
        locked.save(update_fields=["status", "posted_by", "posted_at", "adjustment_movement", "updated_at"])
        return locked
