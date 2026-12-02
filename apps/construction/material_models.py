"""Construction material requests, fulfilments and returns.

These records track physical quantities only. Financial costing remains in the
existing project-cost and accounting workflows.
"""
from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q, Sum
from django.utils import timezone

from apps.core.models import TenantModel
from apps.core.tenancy import get_current_org_id


ZERO = Decimal("0")


def _validate_active_members(instance, fields):
    from apps.organizations.models import Membership

    for field in fields:
        user_id = getattr(instance, f"{field}_id")
        if user_id and not Membership.objects.filter(
            user_id=user_id,
            organization_id=instance.organization_id,
            status=Membership.Status.ACTIVE,
        ).exists():
            raise ValidationError({field: "This user must be an active member of this organization."})


class _MaterialTenantModel(TenantModel):
    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.full_clean()
        return super().save(*args, **kwargs)


class _ImmutableMaterialTenantModel(_MaterialTenantModel):
    """Append-only records created alongside posted inventory movements."""

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if self.pk and type(self).unscoped.filter(pk=self.pk).exists():
            raise ValidationError("Posted material movement records are immutable.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Posted material movement records cannot be deleted.")


class ProjectSiteStore(_MaterialTenantModel):
    """A project-site store assignment. A site may have several stores; a store serves one site."""

    site = models.ForeignKey(
        "construction.ProjectSite", on_delete=models.PROTECT, related_name="store_assignments"
    )
    store = models.OneToOneField(
        "inventory.Store", on_delete=models.PROTECT, related_name="project_site_assignment"
    )
    is_default = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["site__site_code", "store__code"]
        constraints = [
            models.UniqueConstraint(
                fields=["site"], condition=Q(is_default=True, is_active=True),
                name="construction_site_one_default_store",
            ),
        ]

    def clean(self):
        super().clean()
        if self.site_id and self.site.organization_id != self.organization_id:
            raise ValidationError({"site": "The site must belong to this organization."})
        if self.store_id:
            if self.store.organization_id != self.organization_id:
                raise ValidationError({"store": "The store must belong to this organization."})
            if self.store.store_type != "project_site":
                raise ValidationError({"store": "Only project-site stores can be linked to a project site."})
        if self.is_default and not self.is_active:
            raise ValidationError({"is_default": "An inactive site-store assignment cannot be the default."})


class SiteMaterialRequest(_MaterialTenantModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        APPROVED = "approved", "Approved"
        PARTIALLY_FULFILLED = "partially_fulfilled", "Partially fulfilled"
        FULFILLED = "fulfilled", "Fulfilled"
        REJECTED = "rejected", "Rejected"

    site = models.ForeignKey(
        "construction.ProjectSite", on_delete=models.PROTECT, related_name="material_requests"
    )
    store = models.ForeignKey(
        "inventory.Store", on_delete=models.PROTECT, related_name="site_material_requests"
    )
    request_number = models.CharField(max_length=50)
    request_date = models.DateField(default=timezone.localdate)
    required_date = models.DateField(null=True, blank=True)
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="site_material_requests_created"
    )
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.DRAFT)
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True,
        related_name="site_material_requests_submitted",
    )
    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True,
        related_name="site_material_requests_approved",
    )
    approved_at = models.DateTimeField(null=True, blank=True)
    rejected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True,
        related_name="site_material_requests_rejected",
    )
    rejected_at = models.DateTimeField(null=True, blank=True)
    decision_notes = models.TextField(blank=True)
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-request_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "request_number"], name="construction_material_request_no_uniq"
            ),
        ]
        indexes = [
            models.Index(
                fields=["organization", "status", "request_date"],
                name="constr_mat_req_status_idx",
            ),
        ]

    def clean(self):
        super().clean()
        if self.site_id and self.site.organization_id != self.organization_id:
            raise ValidationError({"site": "The site must belong to this organization."})
        if self.store_id:
            if self.store.organization_id != self.organization_id:
                raise ValidationError({"store": "The store must belong to this organization."})
            if not ProjectSiteStore.objects.filter(
                organization_id=self.organization_id, site_id=self.site_id,
                store_id=self.store_id, is_active=True,
            ).exists():
                raise ValidationError({"store": "The selected store is not linked to this project site."})
        if self.required_date and self.request_date and self.required_date < self.request_date:
            raise ValidationError({"required_date": "The required date cannot be before the request date."})
        if self.status != self.Status.DRAFT and (not self.submitted_by_id or not self.submitted_at):
            raise ValidationError({"status": "Submitted requests must record who submitted them and when."})
        if self.status in (
            self.Status.APPROVED, self.Status.PARTIALLY_FULFILLED, self.Status.FULFILLED
        ) and (not self.approved_by_id or not self.approved_at):
            raise ValidationError({"status": "Approved requests must record who approved them and when."})
        if self.status == self.Status.REJECTED and (not self.rejected_by_id or not self.rejected_at):
            raise ValidationError({"status": "Rejected requests must record who rejected them and when."})
        _validate_active_members(
            self, ("requested_by", "submitted_by", "approved_by", "rejected_by")
        )


class SiteMaterialRequestLine(_MaterialTenantModel):
    request = models.ForeignKey(
        SiteMaterialRequest, on_delete=models.PROTECT, related_name="lines"
    )
    item = models.ForeignKey(
        "inventory.InventoryItem", on_delete=models.PROTECT, related_name="site_material_request_lines"
    )
    boq_item = models.ForeignKey(
        "construction.BillItem", on_delete=models.PROTECT, null=True, blank=True,
        related_name="material_request_lines",
    )
    requested_quantity = models.DecimalField(max_digits=20, decimal_places=6)
    approved_quantity = models.DecimalField(
        max_digits=20, decimal_places=6, null=True, blank=True
    )

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(requested_quantity__gt=0), name="construction_material_req_qty_gt0"),
            models.CheckConstraint(
                condition=Q(approved_quantity__isnull=True) | (
                    Q(approved_quantity__gte=0) & Q(approved_quantity__lte=F("requested_quantity"))
                ),
                name="construction_material_approved_qty_valid",
            ),
        ]

    def clean(self):
        super().clean()
        if self.request_id and self.request.organization_id != self.organization_id:
            raise ValidationError({"request": "The line must belong to its request's organization."})
        if self.item_id and self.item.organization_id != self.organization_id:
            raise ValidationError({"item": "The inventory item must belong to this organization."})
        if self.boq_item_id:
            if self.boq_item.organization_id != self.organization_id:
                raise ValidationError({"boq_item": "The BOQ item must belong to this organization."})
            if self.request_id and self.boq_item.project_id != self.request.site.project_id:
                raise ValidationError({"boq_item": "The BOQ item must belong to the request site's project."})
        if self.requested_quantity is not None and self.requested_quantity <= ZERO:
            raise ValidationError({"requested_quantity": "Requested quantity must be greater than zero."})
        if self.approved_quantity is not None and self.requested_quantity is not None:
            if self.approved_quantity < ZERO or self.approved_quantity > self.requested_quantity:
                raise ValidationError({"approved_quantity": "Approved quantity must be between zero and the requested quantity."})

    @property
    def issued_quantity(self):
        total = self.fulfilments.aggregate(total=Sum("quantity"))["total"]
        return total or ZERO

    @property
    def returned_quantity(self):
        total = self.returns.aggregate(total=Sum("quantity"))["total"]
        return total or ZERO

    @property
    def outstanding_quantity(self):
        """Requested quantity not yet issued (returns are reported separately)."""
        return max(self.requested_quantity - self.issued_quantity, ZERO)

    @property
    def net_issued_quantity(self):
        """Issued quantity remaining after recorded returns."""
        return max(self.issued_quantity - self.returned_quantity, ZERO)


class SiteMaterialFulfilment(_ImmutableMaterialTenantModel):
    request = models.ForeignKey(
        SiteMaterialRequest, on_delete=models.PROTECT, related_name="fulfilments"
    )
    idempotency_key = models.CharField(max_length=80)
    reference = models.CharField(max_length=100, blank=True)
    stock_movement = models.OneToOneField(
        "inventory.StockMovement", on_delete=models.PROTECT, related_name="site_material_fulfilment"
    )
    fulfilled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="site_material_fulfilments"
    )
    fulfilled_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-fulfilled_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "idempotency_key"], name="construction_material_fulfil_idem_uniq"
            ),
        ]

    def clean(self):
        super().clean()
        if self.request_id and self.request.organization_id != self.organization_id:
            raise ValidationError({"request": "The fulfilment must belong to the request's organization."})
        if self.stock_movement_id:
            if self.stock_movement.organization_id != self.organization_id:
                raise ValidationError({"stock_movement": "The stock movement must belong to this organization."})
            if self.stock_movement.movement_type != "issue" or self.stock_movement.status != "posted":
                raise ValidationError({"stock_movement": "A fulfilment must reference a posted stock issue."})
        _validate_active_members(self, ("fulfilled_by",))


class SiteMaterialFulfilmentLine(_ImmutableMaterialTenantModel):
    fulfilment = models.ForeignKey(
        SiteMaterialFulfilment, on_delete=models.PROTECT, related_name="lines"
    )
    request_line = models.ForeignKey(
        SiteMaterialRequestLine, on_delete=models.PROTECT, related_name="fulfilments"
    )
    quantity = models.DecimalField(max_digits=20, decimal_places=6)
    stock_movement_line = models.OneToOneField(
        "inventory.StockMovementLine", on_delete=models.PROTECT, related_name="site_material_fulfilment_line"
    )

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(quantity__gt=0), name="construction_material_fulfil_qty_gt0"),
            models.UniqueConstraint(
                fields=["fulfilment", "request_line"],
                name="construction_material_fulfil_line_uniq",
            ),
        ]

    def clean(self):
        super().clean()
        if self.fulfilment_id and self.fulfilment.organization_id != self.organization_id:
            raise ValidationError({"fulfilment": "The line must belong to its fulfilment's organization."})
        if self.request_line_id:
            if self.request_line.organization_id != self.organization_id:
                raise ValidationError({"request_line": "The request line must belong to this organization."})
            if self.fulfilment_id and self.request_line.request_id != self.fulfilment.request_id:
                raise ValidationError({"request_line": "The line must belong to the fulfilled request."})
            if self.stock_movement_line_id:
                if self.stock_movement_line.item_id != self.request_line.item_id:
                    raise ValidationError({"stock_movement_line": "The stock movement item must match the request line."})
                if self.stock_movement_line.movement_id != self.fulfilment.stock_movement_id:
                    raise ValidationError({"stock_movement_line": "The stock movement line must belong to this fulfilment."})


class SiteMaterialReturn(_ImmutableMaterialTenantModel):
    request = models.ForeignKey(
        SiteMaterialRequest, on_delete=models.PROTECT, related_name="returns"
    )
    idempotency_key = models.CharField(max_length=80)
    reference = models.CharField(max_length=100, blank=True)
    stock_movement = models.OneToOneField(
        "inventory.StockMovement", on_delete=models.PROTECT, related_name="site_material_return"
    )
    returned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="site_material_returns"
    )
    returned_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-returned_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "idempotency_key"], name="construction_material_return_idem_uniq"
            ),
        ]

    def clean(self):
        super().clean()
        if self.request_id and self.request.organization_id != self.organization_id:
            raise ValidationError({"request": "The return must belong to the request's organization."})
        if self.stock_movement_id:
            if self.stock_movement.organization_id != self.organization_id:
                raise ValidationError({"stock_movement": "The stock movement must belong to this organization."})
            if self.stock_movement.movement_type != "receipt" or self.stock_movement.status != "posted":
                raise ValidationError({"stock_movement": "A material return must reference a posted stock receipt."})
        _validate_active_members(self, ("returned_by",))


class SiteMaterialReturnLine(_ImmutableMaterialTenantModel):
    material_return = models.ForeignKey(
        SiteMaterialReturn, on_delete=models.PROTECT, related_name="lines"
    )
    request_line = models.ForeignKey(
        SiteMaterialRequestLine, on_delete=models.PROTECT, related_name="returns"
    )
    quantity = models.DecimalField(max_digits=20, decimal_places=6)
    stock_movement_line = models.OneToOneField(
        "inventory.StockMovementLine", on_delete=models.PROTECT, related_name="site_material_return_line"
    )

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(quantity__gt=0), name="construction_material_return_qty_gt0"),
            models.UniqueConstraint(
                fields=["material_return", "request_line"],
                name="construction_material_return_line_uniq",
            ),
        ]

    def clean(self):
        super().clean()
        if self.material_return_id and self.material_return.organization_id != self.organization_id:
            raise ValidationError({"material_return": "The line must belong to its return's organization."})
        if self.request_line_id:
            if self.request_line.organization_id != self.organization_id:
                raise ValidationError({"request_line": "The request line must belong to this organization."})
            if self.material_return_id and self.request_line.request_id != self.material_return.request_id:
                raise ValidationError({"request_line": "The line must belong to the returned request."})
            if self.stock_movement_line_id:
                if self.stock_movement_line.item_id != self.request_line.item_id:
                    raise ValidationError({"stock_movement_line": "The stock movement item must match the request line."})
                if self.stock_movement_line.movement_id != self.material_return.stock_movement_id:
                    raise ValidationError({"stock_movement_line": "The stock movement line must belong to this return."})
