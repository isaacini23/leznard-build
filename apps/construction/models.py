"""Construction projects: contract, budget, variations, costs, subcontracts and claims.
Money flows through the normal sales, purchase and payment records; these models link them
to a project so the project can be costed and reported on."""
from decimal import Decimal

from django.conf import settings

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.contacts.models import Contact, ContactRole
from apps.core.models import TenantModel
from apps.core.tenancy import get_current_org_id

ZERO = Decimal("0")
HUNDRED = Decimal("100")


def _same_company(obj, field, other):
    if other is not None and obj.organization_id and other.organization_id != obj.organization_id:
        raise ValidationError({field: "This record belongs to a different company."})


class _Validated(TenantModel):
    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.full_clean()
        super().save(*args, **kwargs)


def _has_role(contact, role):
    return ContactRole.unscoped.filter(
        organization_id=contact.organization_id, contact=contact, role=role
    ).exists()


class Project(_Validated):
    class Status(models.TextChoices):
        PLANNING = "planning", "Planning"
        ACTIVE = "active", "Active"
        ON_HOLD = "on_hold", "On hold"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    code = models.CharField(max_length=30)
    name = models.CharField(max_length=200)
    client = models.ForeignKey(Contact, on_delete=models.PROTECT, related_name="construction_projects")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PLANNING)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    site_address = models.CharField(max_length=300, blank=True)
    contract_value = models.DecimalField(max_digits=16, decimal_places=2, default=ZERO)
    client_retention_percent = models.DecimalField(
        max_digits=5, decimal_places=2, default=ZERO,
        help_text="Share of each progress invoice the client holds back until the retention is released.",
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "code"], name="unique_project_code"),
            models.CheckConstraint(condition=Q(contract_value__gte=0), name="project_value_not_negative"),
        ]

    def __str__(self):
        return f"{self.code} {self.name}"

    def clean(self):
        super().clean()
        if self.client_id:
            _same_company(self, "client", self.client)
            if not _has_role(self.client, ContactRole.Role.CUSTOMER):
                raise ValidationError({"client": "The client needs the Customer role."})
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValidationError({"end_date": "The end date cannot be before the start date."})
        if not (ZERO <= self.client_retention_percent <= HUNDRED):
            raise ValidationError({"client_retention_percent": "Retention must be between 0 and 100 percent."})


class BudgetLine(_Validated):
    class CostType(models.TextChoices):
        LABOUR = "labour", "Labour"
        MATERIALS = "materials", "Materials"
        SUBCONTRACTORS = "subcontractors", "Subcontractors"
        EQUIPMENT = "equipment", "Equipment and plant"
        OVERHEAD = "overhead", "Site overhead"
        OTHER = "other", "Other"

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="budget_lines")
    cost_type = models.CharField(max_length=15, choices=CostType.choices)
    description = models.CharField(max_length=200)
    budget_amount = models.DecimalField(max_digits=16, decimal_places=2)

    class Meta:
        ordering = ["project", "cost_type", "description"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "cost_type", "description"], name="unique_budget_line"
            ),
            models.CheckConstraint(condition=Q(budget_amount__gte=0), name="budget_not_negative"),
        ]

    def __str__(self):
        return f"{self.get_cost_type_display()}: {self.description}"

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)


class Variation(_Validated):
    """A change to the contract value agreed with the client (extra work or an omission)."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="variations")
    description = models.CharField(max_length=300)
    amount = models.DecimalField(max_digits=16, decimal_places=2, help_text="Negative for an omission.")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    decided_on = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["project", "created_at"]

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)
        if self.amount == 0:
            raise ValidationError({"amount": "A variation must change the contract value."})


class ProjectCost(_Validated):
    """Marks a purchase bill as a cost of a project (and of one budget line)."""

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="costs")
    purchase_bill = models.OneToOneField(
        "sales.PurchaseBill", on_delete=models.PROTECT, related_name="project_cost"
    )
    budget_line = models.ForeignKey(
        BudgetLine, on_delete=models.PROTECT, null=True, blank=True, related_name="costs"
    )

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)
        if self.budget_line_id and self.budget_line.project_id != self.project_id:
            raise ValidationError({"budget_line": "This budget line belongs to a different project."})


class ProjectInvoice(_Validated):
    """A progress invoice billed to the client for a project."""

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="invoices")
    invoice = models.OneToOneField(
        "sales.SalesInvoice", on_delete=models.PROTECT, related_name="project_invoice"
    )
    description = models.CharField(max_length=300, blank=True)
    retention_amount = models.DecimalField(max_digits=16, decimal_places=2, default=ZERO)
    retention_released = models.DecimalField(max_digits=16, decimal_places=2, default=ZERO)

    @property
    def retention_held(self):
        return self.retention_amount - self.retention_released


class BillItem(_Validated):
    """One line of the project's bill of quantities: measured work at an agreed rate."""

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="bill_items")
    section = models.CharField(max_length=100, blank=True)
    item_no = models.CharField(max_length=30)
    description = models.CharField(max_length=300)
    unit = models.CharField(max_length=20, help_text="For example m, m2, m3, no, kg, t, item, sum.")
    quantity = models.DecimalField(max_digits=14, decimal_places=3)
    rate = models.DecimalField(max_digits=14, decimal_places=2)
    quantity_done = models.DecimalField(max_digits=14, decimal_places=3, default=ZERO)
    unit_of_measure = models.ForeignKey(
        "construction.UnitOfMeasure", on_delete=models.PROTECT, null=True, blank=True,
        related_name="boq_items",
    )
    work_breakdown_item = models.ForeignKey(
        "construction.WorkBreakdownItem", on_delete=models.PROTECT, null=True, blank=True,
        related_name="boq_items",
    )
    work_package = models.ForeignKey(
        "construction.WorkPackage", on_delete=models.PROTECT, null=True, blank=True,
        related_name="boq_items",
    )

    class Meta:
        ordering = ["project", "section", "item_no"]
        constraints = [
            models.UniqueConstraint(fields=["project", "item_no"], name="unique_boq_item_no"),
            models.CheckConstraint(condition=Q(quantity__gt=0), name="boq_quantity_positive"),
            models.CheckConstraint(condition=Q(rate__gte=0), name="boq_rate_not_negative"),
            models.CheckConstraint(
                condition=Q(quantity_done__gte=0) & Q(quantity_done__lte=models.F("quantity")),
                name="boq_done_within_quantity",
            ),
        ]

    @property
    def amount(self):
        return (self.quantity * self.rate).quantize(Decimal("0.01"))

    @property
    def value_done(self):
        return (self.quantity_done * self.rate).quantize(Decimal("0.01"))

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)
        if self.quantity_done > self.quantity:
            raise ValidationError({"quantity_done": "Work done cannot be more than the quantity in the bill."})
        if self.unit_of_measure_id:
            _same_company(self, "unit_of_measure", self.unit_of_measure)
            if not self.unit_of_measure.is_active:
                raise ValidationError({"unit_of_measure": "Select an active unit of measure."})
            if self.unit_of_measure.code != self.unit.strip().upper():
                raise ValidationError({"unit_of_measure": "The controlled unit code must match the BOQ unit field."})
        for field in ("work_breakdown_item", "work_package"):
            related = getattr(self, field, None)
            if related is not None:
                _same_company(self, field, related)
                if related.project_id != self.project_id:
                    raise ValidationError({field: "This engineering record must belong to the same project."})
        if self.work_package_id and self.work_breakdown_item_id and self.work_package.wbs_item_id:
            if self.work_package.wbs_item_id != self.work_breakdown_item_id:
                raise ValidationError({"work_breakdown_item": "The BOQ WBS item must match the work package WBS item."})


class Valuation(_Validated):
    """An interim valuation: the value of all work measured to date, less what has already been
    billed, becomes a progress invoice."""

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="valuations")
    number = models.PositiveIntegerField()
    valuation_date = models.DateField()
    work_done_to_date = models.DecimalField(max_digits=16, decimal_places=2)
    previously_billed = models.DecimalField(max_digits=16, decimal_places=2)
    amount = models.DecimalField(max_digits=16, decimal_places=2)
    measurements = models.JSONField(default=dict, blank=True)
    project_invoice = models.OneToOneField(
        "construction.ProjectInvoice", on_delete=models.PROTECT, related_name="valuation"
    )

    class Meta:
        ordering = ["project", "number"]
        constraints = [models.UniqueConstraint(fields=["project", "number"], name="unique_valuation_number")]


class Subcontract(_Validated):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        COMPLETED = "completed", "Completed"
        TERMINATED = "terminated", "Terminated"

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="subcontracts")
    subcontractor = models.ForeignKey(Contact, on_delete=models.PROTECT, related_name="subcontracts")
    description = models.CharField(max_length=300)
    contract_sum = models.DecimalField(max_digits=16, decimal_places=2)
    retention_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("5"))
    budget_line = models.ForeignKey(
        BudgetLine, on_delete=models.PROTECT, null=True, blank=True, related_name="subcontracts"
    )
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        ordering = ["project", "created_at"]
        constraints = [models.CheckConstraint(condition=Q(contract_sum__gt=0), name="subcontract_sum_positive")]

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)
        if self.subcontractor_id:
            _same_company(self, "subcontractor", self.subcontractor)
            if not _has_role(self.subcontractor, ContactRole.Role.SUBCONTRACTOR):
                raise ValidationError({"subcontractor": "This contact needs the Subcontractor role."})
        if not (ZERO <= self.retention_percent <= HUNDRED):
            raise ValidationError({"retention_percent": "Retention must be between 0 and 100 percent."})
        if self.budget_line_id and self.budget_line.project_id != self.project_id:
            raise ValidationError({"budget_line": "This budget line belongs to a different project."})


class SubcontractClaim(_Validated):
    """A progress claim from a subcontractor. Certifying it creates the purchase bill for the
    gross value; the retention stays unpaid on that bill until it is released."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        CERTIFIED = "certified", "Certified"
        CANCELLED = "cancelled", "Cancelled"

    subcontract = models.ForeignKey(Subcontract, on_delete=models.PROTECT, related_name="claims")
    number = models.PositiveIntegerField()
    claim_date = models.DateField()
    description = models.CharField(max_length=300, blank=True)
    gross_amount = models.DecimalField(max_digits=16, decimal_places=2)
    retention_amount = models.DecimalField(max_digits=16, decimal_places=2, default=ZERO)
    retention_released = models.DecimalField(max_digits=16, decimal_places=2, default=ZERO)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    purchase_bill = models.OneToOneField(
        "sales.PurchaseBill", on_delete=models.PROTECT, null=True, blank=True, related_name="subcontract_claim"
    )

    class Meta:
        ordering = ["subcontract", "number"]
        constraints = [
            models.UniqueConstraint(fields=["subcontract", "number"], name="unique_claim_number"),
            models.CheckConstraint(condition=Q(gross_amount__gt=0), name="claim_gross_positive"),
        ]

    @property
    def net_payable(self):
        return self.gross_amount - self.retention_amount

    @property
    def retention_held(self):
        return self.retention_amount - self.retention_released

    def clean(self):
        super().clean()
        if self.subcontract_id:
            _same_company(self, "subcontract", self.subcontract)



class ProjectSite(_Validated):
    """A physical work location within a construction project."""

    class SiteType(models.TextChoices):
        BUILDING = "building", "Building"
        ROAD = "road", "Road"
        BRIDGE = "bridge", "Bridge"
        DRAINAGE = "drainage", "Drainage"
        INFRASTRUCTURE = "infrastructure", "Infrastructure"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        COMPLETED = "completed", "Completed"

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="sites")
    site_code = models.CharField(max_length=30)
    name = models.CharField(max_length=200)
    address = models.CharField(max_length=300, blank=True)
    location_description = models.TextField(blank=True)
    site_type = models.CharField(max_length=20, choices=SiteType.choices, default=SiteType.OTHER)
    site_manager = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="managed_project_sites",
        null=True, blank=True,
    )
    start_date = models.DateField(null=True, blank=True)
    expected_completion_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        ordering = ["project__code", "site_code"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "project", "site_code"],
                name="construction_site_code_per_project",
            ),
        ]

    def clean(self):
        super().clean()
        if self.site_code:
            self.site_code = self.site_code.strip().upper()
        if self.name:
            self.name = self.name.strip()
        if self.project_id:
            _same_company(self, "project", self.project)
        if self.site_manager_id and self.organization_id:
            from apps.organizations.models import Membership
            if not Membership.objects.filter(
                user_id=self.site_manager_id,
                organization_id=self.organization_id,
                status=Membership.Status.ACTIVE,
            ).exists():
                raise ValidationError({
                    "site_manager": "The site manager must be an active member of this organization."
                })
        if self.start_date and self.expected_completion_date and self.expected_completion_date < self.start_date:
            raise ValidationError({
                "expected_completion_date": "Expected completion cannot be before the site start date."
            })

    def __str__(self):
        return f"{self.project.code}/{self.site_code} - {self.name}"


class DailySiteReport(_Validated):
    """One daily report per site and date. Submitted content is immutable except by correction."""

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        APPROVED = "approved", "Approved"

    CONTENT_FIELDS = (
        "report_date", "weather", "working_conditions", "workers_on_site",
        "work_activities", "work_progress", "quantities_completed",
        "materials_received", "materials_used", "equipment_present",
        "delays_and_reasons", "site_instructions", "safety_observations",
        "safety_incidents", "general_remarks",
    )

    site = models.ForeignKey(ProjectSite, on_delete=models.PROTECT, related_name="daily_reports")
    report_date = models.DateField()
    prepared_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="prepared_site_reports"
    )
    weather = models.CharField(max_length=100, blank=True)
    working_conditions = models.TextField(blank=True)
    workers_on_site = models.PositiveIntegerField(default=0)
    work_activities = models.TextField(blank=True)
    work_progress = models.TextField(blank=True)
    quantities_completed = models.JSONField(default=list, blank=True)
    materials_received = models.JSONField(default=list, blank=True)
    materials_used = models.JSONField(default=list, blank=True)
    equipment_present = models.JSONField(default=list, blank=True)
    delays_and_reasons = models.TextField(blank=True)
    site_instructions = models.TextField(blank=True)
    safety_observations = models.TextField(blank=True)
    safety_incidents = models.TextField(blank=True, help_text="Record-only notes; this is not an incident-management workflow.")
    general_remarks = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="submitted_site_reports",
        null=True, blank=True,
    )
    submitted_at = models.DateTimeField(null=True, blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="approved_site_reports",
        null=True, blank=True,
    )
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-report_date", "site__site_code"]
        constraints = [
            models.UniqueConstraint(fields=["site", "report_date"], name="one_daily_report_per_site_date"),
        ]

    def clean(self):
        super().clean()
        if self.site_id:
            _same_company(self, "site", self.site)
        from apps.organizations.models import Membership
        for field in ("prepared_by", "submitted_by", "approved_by"):
            user_id = getattr(self, f"{field}_id")
            if user_id and self.organization_id and not Membership.objects.filter(
                user_id=user_id, organization_id=self.organization_id,
                status=Membership.Status.ACTIVE,
            ).exists():
                raise ValidationError({field: "This user must be an active member of this organization."})
        if self.status == self.Status.SUBMITTED and (not self.submitted_by_id or not self.submitted_at):
            raise ValidationError({"status": "A submitted report must record who submitted it and when."})
        if self.status == self.Status.APPROVED and (
            not self.submitted_by_id or not self.submitted_at or not self.approved_by_id or not self.approved_at
        ):
            raise ValidationError({"status": "An approved report must retain submission and approval audit details."})

    def save(self, *args, **kwargs):
        if self.pk and not getattr(self, "_correction_in_progress", False):
            previous = type(self).unscoped.filter(pk=self.pk).first()
            if previous and previous.status != self.Status.DRAFT:
                changed = [
                    field for field in self.CONTENT_FIELDS
                    if getattr(previous, field) != getattr(self, field)
                ]
                if changed:
                    raise ValidationError({
                        "status": "Submitted or approved reports are immutable; use the audited correction workflow."
                    })
        return super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.site.site_code} - {self.report_date}"


class SiteDiaryEntry(_Validated):
    class EntryType(models.TextChoices):
        WORK_PERFORMED = "work_performed", "Work performed"
        DELAY = "delay", "Delay"
        INSTRUCTION = "instruction", "Instruction"
        SAFETY_OBSERVATION = "safety_observation", "Safety observation"
        VISITOR_INSPECTION = "visitor_inspection", "Visitor or inspection"
        OTHER = "other", "Other"

    report = models.ForeignKey(DailySiteReport, on_delete=models.CASCADE, related_name="entries")
    entry_type = models.CharField(max_length=24, choices=EntryType.choices)
    description = models.TextField()
    entry_time = models.TimeField(null=True, blank=True)
    responsible_person = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="responsible_site_diary_entries",
        null=True, blank=True,
    )
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["entry_time", "created_at"]

    def clean(self):
        super().clean()
        if self.report_id:
            _same_company(self, "report", self.report)
            if self.report.status != DailySiteReport.Status.DRAFT:
                raise ValidationError({"report": "Entries can only be added while the daily report is a draft."})
        if self.responsible_person_id and self.organization_id:
            from apps.organizations.models import Membership
            if not Membership.objects.filter(
                user_id=self.responsible_person_id, organization_id=self.organization_id,
                status=Membership.Status.ACTIVE,
            ).exists():
                raise ValidationError({
                    "responsible_person": "The responsible person must be an active member of this organization."
                })

    def __str__(self):
        return f"{self.get_entry_type_display()} - {self.report}"


class SiteDiaryCorrection(_Validated):
    """A proposed correction to a submitted/approved report, applied with before/after snapshots."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPLIED = "applied", "Applied"
        REJECTED = "rejected", "Rejected"

    report = models.ForeignKey(DailySiteReport, on_delete=models.PROTECT, related_name="corrections")
    reason = models.TextField()
    proposed_changes = models.JSONField()
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="requested_site_diary_corrections"
    )
    requested_at = models.DateTimeField(auto_now_add=True)
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="decided_site_diary_corrections",
        null=True, blank=True,
    )
    decided_at = models.DateTimeField(null=True, blank=True)
    before_snapshot = models.JSONField(default=dict, blank=True)
    after_snapshot = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ["-requested_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["report"], condition=models.Q(status="pending"),
                name="one_pending_diary_correction",
            ),
        ]

    def clean(self):
        super().clean()
        if self.report_id:
            _same_company(self, "report", self.report)
            if self.report.status == DailySiteReport.Status.DRAFT:
                raise ValidationError({"report": "Corrections are only available after report submission."})
        if not (self.reason or "").strip():
            raise ValidationError({"reason": "A correction reason is required."})
        if self.organization_id:
            from apps.organizations.models import Membership
            for field in ("requested_by", "decided_by"):
                user_id = getattr(self, f"{field}_id")
                if user_id and not Membership.objects.filter(
                    user_id=user_id, organization_id=self.organization_id,
                    status=Membership.Status.ACTIVE,
                ).exists():
                    raise ValidationError({field: "This user must be an active member of this organization."})
        if not isinstance(self.proposed_changes, dict) or not self.proposed_changes:
            raise ValidationError({"proposed_changes": "Provide at least one proposed field change."})
        invalid = set(self.proposed_changes) - set(DailySiteReport.CONTENT_FIELDS)
        if invalid:
            raise ValidationError({
                "proposed_changes": f"These fields cannot be corrected: {', '.join(sorted(invalid))}."
            })


# Register optional engineering models alongside the existing construction domain.
from .engineering_models import (  # noqa: E402,F401
    EngineeringLocation, RoadAlignment, RoadSection, UnitOfMeasure,
    WorkBreakdownItem, WorkPackage,
)


# Register the construction material workflow models with Django.
from . import material_models  # noqa: E402,F401
