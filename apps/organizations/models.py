import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.core.models import TenantModel


class BusinessType(models.TextChoices):
    CONSTRUCTION = "construction", "Construction"
    REAL_ESTATE = "real_estate", "Real Estate"
    GENERAL_BUSINESS = "general_business", "General Business"
    LOGISTICS = "logistics", "Logistics"
    ACCOUNTING_FIRM = "accounting_firm", "Accounting Firm"
    OTHER = "other", "Other"


class Organization(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=200)
    legal_name = models.CharField(max_length=200, blank=True)
    country = models.CharField(max_length=2, default="NG")
    base_currency = models.CharField(max_length=3, default="NGN")
    fiscal_year_start_month = models.PositiveSmallIntegerField(default=1)
    business_type = models.CharField(
        max_length=32,
        choices=BusinessType.choices,
        default=BusinessType.GENERAL_BUSINESS,
    )
    # Immutable signup anchor; existing organizations are backfilled from created_at.
    business_type_registered_at = models.DateTimeField(default=timezone.now, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.name


class Membership(models.Model):
    class Status(models.TextChoices):
        ACTIVE = "active"
        SUSPENDED = "suspended"
        REMOVED = "removed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships"
    )
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="memberships"
    )
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "organization"], name="one_membership_per_user_and_org"
            )
        ]


class BusinessTypeChange(TenantModel):
    class Source(models.TextChoices):
        OWNER = "owner", "Company owner"
        PLATFORM_ADMIN = "platform_admin", "Platform administrator"

    previous_business_type = models.CharField(max_length=32, choices=BusinessType.choices)
    new_business_type = models.CharField(max_length=32, choices=BusinessType.choices)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="business_type_changes",
    )
    source = models.CharField(max_length=20, choices=Source.choices)
    reason = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ("-created_at",)

    def __str__(self):
        return f"{self.previous_business_type} -> {self.new_business_type}"
