from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel
from apps.core.tenancy import get_current_org_id
from apps.organizations.models import Membership


def _belongs_to_organization(model, object_id, organization_id):
    return model.unscoped.filter(
        pk=object_id, organization_id=organization_id
    ).exists()


class InventoryTenantModel(TenantModel):
    """Tenant model that validates domain relationships before persistence."""

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        active_org_id = get_current_org_id()
        if active_org_id is not None and self.organization_id is None:
            self.organization_id = active_org_id
        if active_org_id is not None and self.organization_id == active_org_id:
            self.full_clean()
        return super().save(*args, **kwargs)


class MaterialCategory(InventoryTenantModel):
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=30)
    description = models.CharField(max_length=300, blank=True)
    parent = models.ForeignKey(
        "self", on_delete=models.PROTECT, related_name="children",
        null=True, blank=True,
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "name"], name="inv_cat_name_org_uniq"),
            models.UniqueConstraint(fields=["organization", "code"], name="inv_cat_code_org_uniq"),
        ]

    def clean(self):
        super().clean()
        self.name = self.name.strip()
        self.code = self.code.strip().upper()
        if self.parent_id:
            parent = MaterialCategory.unscoped.filter(pk=self.parent_id).first()
            if parent is None or parent.organization_id != self.organization_id:
                raise ValidationError({"parent": "The parent category must belong to this organization."})
            if self.pk and parent.pk == self.pk:
                raise ValidationError({"parent": "A category cannot be its own parent."})
            ancestor = parent
            while ancestor is not None:
                if self.pk and ancestor.pk == self.pk:
                    raise ValidationError({"parent": "Category hierarchy cannot contain a cycle."})
                ancestor = (
                    MaterialCategory.unscoped.filter(pk=ancestor.parent_id).first()
                    if ancestor.parent_id else None
                )

    def __str__(self):
        return f"{self.code} - {self.name}"


class UnitOfMeasure(InventoryTenantModel):
    code = models.CharField(max_length=20)
    name = models.CharField(max_length=80)
    dimension = models.CharField(
        max_length=32,
        help_text="Physical dimension such as mass, length, volume or count.",
    )
    precision = models.PositiveSmallIntegerField(
        default=2,
        help_text="Maximum decimal places accepted when recording this unit.",
    )

    class Meta:
        ordering = ["dimension", "name"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "code"], name="inv_unit_code_org_uniq"),
            models.CheckConstraint(condition=Q(precision__lte=6), name="inv_unit_precision_max"),
        ]

    def clean(self):
        super().clean()
        self.code = self.code.strip().upper()
        self.name = self.name.strip()
        self.dimension = self.dimension.strip().lower()
        if self.pk:
            existing = UnitConversion.unscoped.filter(
                Q(from_unit_id=self.pk) | Q(to_unit_id=self.pk),
                organization_id=self.organization_id,
            ).select_related("from_unit", "to_unit")
            for conversion in existing:
                other = conversion.to_unit if conversion.from_unit_id == self.pk else conversion.from_unit
                if other.dimension != self.dimension:
                    raise ValidationError({
                        "dimension": "The unit dimension cannot change while incompatible conversions exist."
                    })
        if self.precision > 6:
            raise ValidationError({"precision": "Precision must be between 0 and 6 decimal places."})

    def __str__(self):
        return f"{self.code} ({self.name})"


class UnitConversion(InventoryTenantModel):
    from_unit = models.ForeignKey(
        UnitOfMeasure, on_delete=models.PROTECT, related_name="conversions_from"
    )
    to_unit = models.ForeignKey(
        UnitOfMeasure, on_delete=models.PROTECT, related_name="conversions_to"
    )
    factor = models.DecimalField(
        max_digits=20, decimal_places=10,
        help_text="Quantity of the destination unit equivalent to one source unit.",
    )

    class Meta:
        ordering = ["from_unit__code", "to_unit__code"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "from_unit", "to_unit"],
                name="inv_conversion_pair_uniq",
            ),
            models.CheckConstraint(condition=Q(factor__gt=0), name="inv_conversion_factor_gt0"),
        ]

    def clean(self):
        super().clean()
        if self.from_unit_id and not _belongs_to_organization(
            UnitOfMeasure, self.from_unit_id, self.organization_id
        ):
            raise ValidationError({"from_unit": "The source unit must belong to this organization."})
        if self.to_unit_id and not _belongs_to_organization(
            UnitOfMeasure, self.to_unit_id, self.organization_id
        ):
            raise ValidationError({"to_unit": "The destination unit must belong to this organization."})
        if self.from_unit_id and self.to_unit_id:
            if self.from_unit_id == self.to_unit_id:
                raise ValidationError({"to_unit": "A unit cannot be converted to itself."})
            source = UnitOfMeasure.unscoped.filter(pk=self.from_unit_id).first()
            destination = UnitOfMeasure.unscoped.filter(pk=self.to_unit_id).first()
            if source and destination and source.dimension != destination.dimension:
                raise ValidationError({"to_unit": "Conversions are allowed only between units of the same dimension."})
            if UnitConversion.unscoped.filter(
                organization_id=self.organization_id,
                from_unit_id=self.to_unit_id,
                to_unit_id=self.from_unit_id,
            ).exclude(pk=self.pk).exists():
                raise ValidationError({
                    "to_unit": "The inverse conversion already exists; store one direction only."
                })
        if self.factor is not None and self.factor <= 0:
            raise ValidationError({"factor": "The conversion factor must be greater than zero."})

    def __str__(self):
        return f"1 {self.from_unit.code} = {self.factor} {self.to_unit.code}"


class InventoryItem(InventoryTenantModel):
    sku = models.CharField(max_length=50)
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    category = models.ForeignKey(
        MaterialCategory, on_delete=models.PROTECT, related_name="items",
        null=True, blank=True,
    )
    base_unit = models.ForeignKey(
        UnitOfMeasure, on_delete=models.PROTECT, related_name="inventory_items"
    )
    track_lot = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sku"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "sku"], name="inv_item_sku_org_uniq"),
        ]

    def clean(self):
        super().clean()
        self.sku = self.sku.strip().upper()
        self.name = self.name.strip()
        if self.category_id and not _belongs_to_organization(
            MaterialCategory, self.category_id, self.organization_id
        ):
            raise ValidationError({"category": "The category must belong to this organization."})
        if self.base_unit_id and not _belongs_to_organization(
            UnitOfMeasure, self.base_unit_id, self.organization_id
        ):
            raise ValidationError({"base_unit": "The base unit must belong to this organization."})

    def __str__(self):
        return f"{self.sku} - {self.name}"


class Store(InventoryTenantModel):
    class StoreType(models.TextChoices):
        CENTRAL = "central", "Central warehouse"
        PROJECT_SITE = "project_site", "Project site store"
        TRANSIT = "transit", "Transit"
        OTHER = "other", "Other"

    code = models.CharField(max_length=30)
    name = models.CharField(max_length=150)
    store_type = models.CharField(
        max_length=20, choices=StoreType.choices, default=StoreType.CENTRAL
    )
    description = models.CharField(max_length=300, blank=True)
    address = models.CharField(max_length=300, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "code"], name="inv_store_code_org_uniq"),
        ]

    def clean(self):
        super().clean()
        self.code = self.code.strip().upper()
        self.name = self.name.strip()

    def __str__(self):
        return f"{self.code} - {self.name}"


class StoreLocation(InventoryTenantModel):
    store = models.ForeignKey(Store, on_delete=models.PROTECT, related_name="locations")
    code = models.CharField(max_length=30)
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=300, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["store__code", "code"]
        constraints = [
            models.UniqueConstraint(fields=["store", "code"], name="inv_loc_store_code_uniq"),
        ]

    def clean(self):
        super().clean()
        self.code = self.code.strip().upper()
        self.name = self.name.strip()
        if self.store_id and not _belongs_to_organization(
            Store, self.store_id, self.organization_id
        ):
            raise ValidationError({"store": "The store must belong to this organization."})

    def __str__(self):
        return f"{self.store.code}/{self.code}"


class StoreUserAccess(InventoryTenantModel):
    store = models.ForeignKey(Store, on_delete=models.CASCADE, related_name="user_access")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
        related_name="inventory_store_access",
    )
    can_view = models.BooleanField(default=True)
    can_manage_locations = models.BooleanField(default=False)

    class Meta:
        ordering = ["store__code", "user__email"]
        constraints = [
            models.UniqueConstraint(fields=["store", "user"], name="inv_access_store_user_uniq"),
        ]

    def clean(self):
        super().clean()
        if self.store_id and not _belongs_to_organization(
            Store, self.store_id, self.organization_id
        ):
            raise ValidationError({"store": "The store must belong to this organization."})
        if self.user_id and not Membership.objects.filter(
            user_id=self.user_id,
            organization_id=self.organization_id,
            status=Membership.Status.ACTIVE,
        ).exists():
            raise ValidationError({"user": "The user must be an active member of this organization."})
        if self.can_manage_locations and not self.can_view:
            raise ValidationError({
                "can_view": "Users who manage store locations must also be allowed to view the store."
            })

    def __str__(self):
        return f"{self.user} access to {self.store}"


# Import operational models so Django discovers them with the inventory app.
from .stock_models import (  # noqa: E402,F401
    StockCount, StockCountLine, StockLedgerEntry, StockMovement,
    StockMovementLine, StockReservation,
)
