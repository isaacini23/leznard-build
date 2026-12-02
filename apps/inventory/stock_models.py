from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel
from apps.core.tenancy import get_current_org_id
from .models import InventoryItem, Store, StoreLocation


class StockMovement(TenantModel):
    class MovementType(models.TextChoices):
        RECEIPT = "receipt", "Receipt"
        ISSUE = "issue", "Issue"
        TRANSFER = "transfer", "Transfer"
        ADJUSTMENT = "adjustment", "Adjustment"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        POSTED = "posted", "Posted"
        VOID = "void", "Void"

    movement_type = models.CharField(max_length=16, choices=MovementType.choices)
    reference = models.CharField(max_length=100, blank=True)
    idempotency_key = models.CharField(max_length=100)
    movement_date = models.DateField()
    reason = models.CharField(max_length=300, blank=True)
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="inventory_movements_created")
    posted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="inventory_movements_posted")
    posted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-movement_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "idempotency_key"], name="inv_movement_idempotency_uniq"),
        ]

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.full_clean()
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        if self.status == self.Status.POSTED and (not self.posted_at or not self.posted_by_id):
            raise ValidationError("Posted movements require posting audit details.")


class StockMovementLine(TenantModel):
    class AdjustmentDirection(models.TextChoices):
        INCREASE = "increase", "Increase"
        DECREASE = "decrease", "Decrease"

    movement = models.ForeignKey(StockMovement, on_delete=models.PROTECT, related_name="lines")
    item = models.ForeignKey(InventoryItem, on_delete=models.PROTECT, related_name="stock_movement_lines")
    quantity = models.DecimalField(max_digits=20, decimal_places=6)
    from_store = models.ForeignKey(Store, on_delete=models.PROTECT, null=True, blank=True, related_name="outgoing_stock_lines")
    from_location = models.ForeignKey(StoreLocation, on_delete=models.PROTECT, null=True, blank=True, related_name="outgoing_stock_lines")
    to_store = models.ForeignKey(Store, on_delete=models.PROTECT, null=True, blank=True, related_name="incoming_stock_lines")
    to_location = models.ForeignKey(StoreLocation, on_delete=models.PROTECT, null=True, blank=True, related_name="incoming_stock_lines")
    adjustment_direction = models.CharField(max_length=8, choices=AdjustmentDirection.choices, blank=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(quantity__gt=0), name="inv_movement_line_qty_gt0"),
        ]

    def clean(self):
        super().clean()
        if self.quantity is not None and self.quantity <= 0:
            raise ValidationError({"quantity": "Movement quantity must be greater than zero."})
        if self.movement_id and self.organization_id != self.movement.organization_id:
            raise ValidationError({"movement": "Movement line must belong to the movement's organization."})
        if self.item_id and self.organization_id != self.item.organization_id:
            raise ValidationError({"item": "Item must belong to this organization."})
        for field in ("from_store", "to_store", "from_location", "to_location"):
            obj = getattr(self, field, None)
            if obj and obj.organization_id != self.organization_id:
                raise ValidationError({field: "Location and store must belong to this organization."})
        if self.from_location_id and self.from_location.store_id != self.from_store_id:
            raise ValidationError({"from_location": "Source location must belong to the source store."})
        if self.to_location_id and self.to_location.store_id != self.to_store_id:
            raise ValidationError({"to_location": "Destination location must belong to the destination store."})
        if self.movement_id:
            kind = self.movement.movement_type
            valid = {
                StockMovement.MovementType.RECEIPT: bool(self.to_store_id and not self.from_store_id),
                StockMovement.MovementType.ISSUE: bool(self.from_store_id and not self.to_store_id),
                StockMovement.MovementType.TRANSFER: bool(self.from_store_id and self.to_store_id and self.from_store_id != self.to_store_id),
                StockMovement.MovementType.ADJUSTMENT: bool(self.adjustment_direction) and bool((self.from_store_id and not self.to_store_id) or (self.to_store_id and not self.from_store_id)),
            }.get(kind, False)
            if not valid:
                raise ValidationError("Stores and direction do not match the movement type.")

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.full_clean()
        super().save(*args, **kwargs)


class StockLedgerEntry(TenantModel):
    """Append-only signed quantity event. Never edit or delete posted entries."""
    movement_line = models.ForeignKey(StockMovementLine, on_delete=models.PROTECT, related_name="ledger_entries")
    item = models.ForeignKey(InventoryItem, on_delete=models.PROTECT, related_name="ledger_entries")
    store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="ledger_entries")
    location = models.ForeignKey(StoreLocation, on_delete=models.PROTECT, null=True, blank=True, related_name="ledger_entries")
    quantity_delta = models.DecimalField(max_digits=20, decimal_places=6)

    class Meta:
        ordering = ["created_at", "id"]
        constraints = [
            models.UniqueConstraint(fields=["movement_line", "store"], name="inv_ledger_line_store_uniq"),
            models.CheckConstraint(condition=Q(quantity_delta__gt=0) | Q(quantity_delta__lt=0), name="inv_ledger_delta_nonzero"),
        ]
        indexes = [
            models.Index(fields=["organization", "item", "store"], name="inv_ledger_item_store_idx"),
        ]

    def save(self, *args, **kwargs):
        if self.pk and StockLedgerEntry.unscoped.filter(pk=self.pk).exists():
            raise ValidationError("Posted stock ledger entries are immutable.")
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.full_clean()
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Posted stock ledger entries cannot be deleted.")


class StockReservation(TenantModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        RELEASED = "released", "Released"
        FULFILLED = "fulfilled", "Fulfilled"
        CANCELLED = "cancelled", "Cancelled"

    item = models.ForeignKey(InventoryItem, on_delete=models.PROTECT, related_name="reservations")
    store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="reservations")
    quantity = models.DecimalField(max_digits=20, decimal_places=6)
    reference = models.CharField(max_length=100)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)
    reserved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="inventory_reservations")
    released_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["organization", "item", "store", "status"], name="inv_reservation_lookup_idx")]

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.full_clean()
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        if self.quantity is not None and self.quantity <= 0:
            raise ValidationError({"quantity": "Reservation quantity must be greater than zero."})
        if self.item_id and self.item.organization_id != self.organization_id:
            raise ValidationError({"item": "Item must belong to this organization."})
        if self.store_id and self.store.organization_id != self.organization_id:
            raise ValidationError({"store": "Store must belong to this organization."})


class StockCount(TenantModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        POSTED = "posted", "Posted"

    store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="stock_counts")
    reference = models.CharField(max_length=100)
    count_date = models.DateField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="inventory_counts_created")
    posted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="inventory_counts_posted")
    posted_at = models.DateTimeField(null=True, blank=True)
    adjustment_movement = models.OneToOneField(StockMovement, on_delete=models.PROTECT, null=True, blank=True, related_name="stock_count")

    class Meta:
        ordering = ["-count_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "reference"], name="inv_stock_count_ref_uniq"),
        ]

    def clean(self):
        super().clean()
        if self.store_id and self.store.organization_id != self.organization_id:
            raise ValidationError({"store": "Stock count store must belong to this organization."})
        if self.status == self.Status.POSTED and (not self.posted_at or not self.posted_by_id):
            raise ValidationError("Posted stock counts require posting audit details.")

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.full_clean()
        super().save(*args, **kwargs)


class StockCountLine(TenantModel):
    stock_count = models.ForeignKey(StockCount, on_delete=models.PROTECT, related_name="lines")
    item = models.ForeignKey(InventoryItem, on_delete=models.PROTECT, related_name="stock_count_lines")
    system_quantity = models.DecimalField(max_digits=20, decimal_places=6)
    counted_quantity = models.DecimalField(max_digits=20, decimal_places=6)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["stock_count", "item"], name="inv_stock_count_item_uniq"),
            models.CheckConstraint(condition=Q(system_quantity__gte=0), name="inv_stock_count_system_nonneg"),
            models.CheckConstraint(condition=Q(counted_quantity__gte=0), name="inv_stock_count_counted_nonneg"),
        ]

    @property
    def variance(self):
        return self.counted_quantity - self.system_quantity

    def clean(self):
        super().clean()
        if self.stock_count_id and self.organization_id != self.stock_count.organization_id:
            raise ValidationError({"stock_count": "Count line must belong to its stock count's organization."})
        if self.stock_count_id and self.stock_count.status != StockCount.Status.DRAFT:
            raise ValidationError("Posted stock counts cannot be edited.")
        if self.item_id and self.item.organization_id != self.organization_id:
            raise ValidationError({"item": "Item must belong to this organization."})

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.full_clean()
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.stock_count.status != StockCount.Status.DRAFT:
            raise ValidationError("Lines in posted stock counts cannot be deleted.")
        return super().delete(*args, **kwargs)
