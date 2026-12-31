"""Optional engineering structure layered onto existing construction projects."""
from decimal import Decimal
import re

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from .models import _Validated, _same_company, Project, ProjectSite


class UnitOfMeasure(_Validated):
    """Tenant-controlled unit catalogue; legacy BOQ unit text remains supported."""

    class Dimension(models.TextChoices):
        LENGTH = "length", "Length"
        AREA = "area", "Area"
        VOLUME = "volume", "Volume"
        MASS = "mass", "Mass"
        COUNT = "count", "Count"
        TIME = "time", "Time"
        OTHER = "other", "Other"

    code = models.CharField(max_length=20)
    name = models.CharField(max_length=80)
    dimension = models.CharField(max_length=12, choices=Dimension.choices, default=Dimension.OTHER)
    decimal_places = models.PositiveSmallIntegerField(default=3)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["dimension", "code"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "code"], name="construction_uom_code_org"),
            models.CheckConstraint(condition=Q(decimal_places__lte=6), name="construction_uom_precision_max_6"),
        ]

    def clean(self):
        super().clean()
        self.code = (self.code or "").strip().upper()
        self.name = (self.name or "").strip()
        if not self.code or not re.fullmatch(r"[A-Z0-9][A-Z0-9._/-]{0,19}", self.code):
            raise ValidationError({"code": "Use a short uppercase unit code (letters, numbers, . _ / -)."})
        if not self.name:
            raise ValidationError({"name": "A unit name is required."})


class WorkBreakdownItem(_Validated):
    """Hierarchical project WBS node; independent of whether the project is a road or building."""

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="work_breakdown_items")
    parent = models.ForeignKey("self", on_delete=models.PROTECT, null=True, blank=True, related_name="children")
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    sequence = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sequence", "code"]
        constraints = [
            models.UniqueConstraint(fields=["project", "code"], name="construction_wbs_code_project"),
        ]

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)
        if self.parent_id:
            _same_company(self, "parent", self.parent)
            if self.parent.project_id != self.project_id:
                raise ValidationError({"parent": "The parent WBS item must belong to the same project."})
            if self.pk and self.parent_id == self.pk:
                raise ValidationError({"parent": "A WBS item cannot be its own parent."})
            ancestor = self.parent
            seen = set()
            while ancestor is not None:
                if ancestor.pk == self.pk or ancestor.pk in seen:
                    raise ValidationError({"parent": "WBS parent relationships cannot contain a cycle."})
                seen.add(ancestor.pk)
                ancestor = ancestor.parent


class WorkPackage(_Validated):
    """Executable package of work linked to a project, optional site/WBS and BOQ items."""

    class Status(models.TextChoices):
        PLANNED = "planned", "Planned"
        ACTIVE = "active", "Active"
        ON_HOLD = "on_hold", "On hold"
        COMPLETED = "completed", "Completed"
        CANCELLED = "cancelled", "Cancelled"

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="work_packages")
    site = models.ForeignKey(ProjectSite, on_delete=models.PROTECT, null=True, blank=True, related_name="work_packages")
    wbs_item = models.ForeignKey(WorkBreakdownItem, on_delete=models.PROTECT, null=True, blank=True, related_name="work_packages")
    parent = models.ForeignKey("self", on_delete=models.PROTECT, null=True, blank=True, related_name="children")
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PLANNED)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)

    class Meta:
        ordering = ["code"]
        constraints = [models.UniqueConstraint(fields=["project", "code"], name="construction_package_code_project")]

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)
        for field in ("site", "wbs_item", "parent"):
            related = getattr(self, field, None)
            if related is not None:
                _same_company(self, field, related)
                if related.project_id != self.project_id:
                    raise ValidationError({field: "This record must belong to the same project."})
        if self.parent_id:
            if self.pk and self.parent_id == self.pk:
                raise ValidationError({"parent": "A work package cannot be its own parent."})
            ancestor, seen = self.parent, set()
            while ancestor is not None:
                if ancestor.pk == self.pk or ancestor.pk in seen:
                    raise ValidationError({"parent": "Work package parent relationships cannot contain a cycle."})
                seen.add(ancestor.pk)
                ancestor = ancestor.parent
        if self.start_date and self.end_date and self.end_date < self.start_date:
            raise ValidationError({"end_date": "The end date cannot be before the start date."})


class RoadAlignment(_Validated):
    """Optional horizontal road corridor reference; chainage values are metres from project datum."""

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="road_alignments")
    site = models.ForeignKey(ProjectSite, on_delete=models.PROTECT, null=True, blank=True, related_name="road_alignments")
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=200)
    start_chainage_m = models.DecimalField(max_digits=14, decimal_places=3, default=Decimal("0"))
    end_chainage_m = models.DecimalField(max_digits=14, decimal_places=3)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(fields=["project", "code"], name="construction_alignment_code_project"),
            models.CheckConstraint(condition=Q(start_chainage_m__gte=0), name="construction_alignment_start_nonnegative"),
            models.CheckConstraint(condition=Q(end_chainage_m__gt=models.F("start_chainage_m")), name="construction_alignment_range_positive"),
        ]

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)
        if self.site_id:
            _same_company(self, "site", self.site)
            if self.site.project_id != self.project_id:
                raise ValidationError({"site": "The alignment site must belong to the same project."})
        if self.start_chainage_m is not None and self.end_chainage_m is not None:
            if self.start_chainage_m < 0 or self.end_chainage_m <= self.start_chainage_m:
                raise ValidationError({"end_chainage_m": "End chainage must be greater than a non-negative start chainage."})


def _station_to_metres(value):
    if not value:
        return None
    match = re.fullmatch(r"(\d+)\+(\d{1,3}(?:\.\d{1,3})?)", value.strip())
    if not match:
        raise ValidationError("Use station notation such as 12+345 or 12+345.250.")
    return Decimal(match.group(1)) * Decimal("1000") + Decimal(match.group(2))


class RoadSection(_Validated):
    """A non-overlapping chainage interval on an existing road alignment."""

    alignment = models.ForeignKey(RoadAlignment, on_delete=models.PROTECT, related_name="sections")
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=200)
    start_chainage_m = models.DecimalField(max_digits=14, decimal_places=3)
    end_chainage_m = models.DecimalField(max_digits=14, decimal_places=3)
    start_station = models.CharField(max_length=30, blank=True)
    end_station = models.CharField(max_length=30, blank=True)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["start_chainage_m", "code"]
        constraints = [
            models.UniqueConstraint(fields=["alignment", "code"], name="construction_road_section_code"),
            models.CheckConstraint(condition=Q(start_chainage_m__gte=0), name="construction_section_start_nonnegative"),
            models.CheckConstraint(condition=Q(end_chainage_m__gt=models.F("start_chainage_m")), name="construction_section_range_positive"),
        ]

    @property
    def project_id(self):
        return self.alignment.project_id

    def clean(self):
        super().clean()
        if self.alignment_id:
            _same_company(self, "alignment", self.alignment)
            if self.start_chainage_m < self.alignment.start_chainage_m or self.end_chainage_m > self.alignment.end_chainage_m or self.end_chainage_m <= self.start_chainage_m:
                raise ValidationError({"start_chainage_m": "Section chainage must be a positive range within its alignment."})
        for field in ("start_station", "end_station"):
            value = getattr(self, field)
            if value:
                metres = _station_to_metres(value)
                expected = self.start_chainage_m if field == "start_station" else self.end_chainage_m
                if metres != expected:
                    raise ValidationError({field: "Station reference must match its chainage value in metres."})
        if self.alignment_id and self.start_chainage_m is not None and self.end_chainage_m is not None:
            overlaps = RoadSection.objects.filter(alignment_id=self.alignment_id).exclude(pk=self.pk).filter(
                start_chainage_m__lt=self.end_chainage_m,
                end_chainage_m__gt=self.start_chainage_m,
            )
            if overlaps.exists():
                raise ValidationError({"start_chainage_m": "Road sections on one alignment cannot overlap."})


class EngineeringLocation(_Validated):
    """Flexible location hierarchy for building zones/floors/rooms or linear infrastructure locations."""

    class LocationType(models.TextChoices):
        AREA = "area", "Area"
        ZONE = "zone", "Zone"
        BUILDING = "building", "Building"
        FLOOR = "floor", "Floor"
        ROOM = "room", "Room"
        STRUCTURE = "structure", "Structure"
        ROAD_SECTION = "road_section", "Road section"
        CHAINAGE_RANGE = "chainage_range", "Chainage range"
        OTHER = "other", "Other"

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="engineering_locations")
    site = models.ForeignKey(ProjectSite, on_delete=models.PROTECT, null=True, blank=True, related_name="engineering_locations")
    parent = models.ForeignKey("self", on_delete=models.PROTECT, null=True, blank=True, related_name="children")
    alignment = models.ForeignKey(RoadAlignment, on_delete=models.PROTECT, null=True, blank=True, related_name="locations")
    road_section = models.ForeignKey(RoadSection, on_delete=models.PROTECT, null=True, blank=True, related_name="locations")
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=200)
    location_type = models.CharField(max_length=20, choices=LocationType.choices, default=LocationType.OTHER)
    start_chainage_m = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    end_chainage_m = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["code"]
        constraints = [models.UniqueConstraint(fields=["project", "code"], name="construction_location_code_project")]

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)
        for field in ("site", "parent", "alignment", "road_section"):
            related = getattr(self, field, None)
            if related is None:
                continue
            _same_company(self, field, related)
            related_project_id = related.project_id if field != "road_section" else related.alignment.project_id
            if related_project_id != self.project_id:
                raise ValidationError({field: "This location reference must belong to the same project."})
        if self.parent_id:
            if self.pk and self.parent_id == self.pk:
                raise ValidationError({"parent": "A location cannot be its own parent."})
            ancestor, seen = self.parent, set()
            while ancestor is not None:
                if ancestor.pk == self.pk or ancestor.pk in seen:
                    raise ValidationError({"parent": "Location parent relationships cannot contain a cycle."})
                seen.add(ancestor.pk)
                ancestor = ancestor.parent
        if self.alignment_id and self.alignment.site_id and self.site_id and self.alignment.site_id != self.site_id:
            raise ValidationError({"site": "The location site must match the alignment site."})
        if self.alignment_id and self.start_chainage_m is not None and (
            self.start_chainage_m < self.alignment.start_chainage_m
            or self.end_chainage_m is None
            or self.end_chainage_m > self.alignment.end_chainage_m
        ):
            raise ValidationError({"start_chainage_m": "Location chainage must be within the selected alignment."})
        if self.parent_id and self.parent.site_id and self.site_id and self.parent.site_id != self.site_id:
            raise ValidationError({"site": "A child location must remain within its parent site."})
        if self.road_section_id:
            if self.alignment_id and self.alignment_id != self.road_section.alignment_id:
                raise ValidationError({"alignment": "The road section must belong to the selected alignment."})
            if self.start_chainage_m is not None and (
                self.start_chainage_m < self.road_section.start_chainage_m
                or self.end_chainage_m is None
                or self.end_chainage_m > self.road_section.end_chainage_m
            ):
                raise ValidationError({"start_chainage_m": "Location chainage must be within the selected road section."})
        if (self.start_chainage_m is None) != (self.end_chainage_m is None):
            raise ValidationError({"end_chainage_m": "Provide both chainage bounds or neither."})
        if self.start_chainage_m is not None and (
            self.start_chainage_m < 0 or self.end_chainage_m <= self.start_chainage_m
        ):
            raise ValidationError({"end_chainage_m": "End chainage must exceed a non-negative start chainage."})


class EngineeringRecordBase(_Validated):
    """Shared tenant/project/site ownership for technical engineering records."""

    class Status(models.TextChoices):
        PLANNED = "planned", "Planned"
        IN_PROGRESS = "in_progress", "In progress"
        COMPLETED = "completed", "Completed"
        ON_HOLD = "on_hold", "On hold"
        REJECTED = "rejected", "Rejected"

    project = models.ForeignKey(Project, on_delete=models.PROTECT, related_name="%(class)s_records")
    site = models.ForeignKey(
        ProjectSite, on_delete=models.PROTECT, null=True, blank=True,
        related_name="%(class)s_records",
    )
    code = models.CharField(max_length=40)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PLANNED)
    remarks = models.TextField(blank=True)

    class Meta:
        abstract = True

    def clean(self):
        super().clean()
        if self.project_id:
            _same_company(self, "project", self.project)
        if self.site_id:
            _same_company(self, "site", self.site)
            if self.site.project_id != self.project_id:
                raise ValidationError({"site": "The site must belong to the same project."})


class EarthworkRecord(EngineeringRecordBase):
    """Earthworks measurement and quality record for a project location or road section."""

    class Activity(models.TextChoices):
        CLEARING = "clearing", "Clearing and grubbing"
        EXCAVATION = "excavation", "Excavation"
        EMBANKMENT = "embankment", "Embankment"
        FILLING = "filling", "Filling"
        SUBGRADE = "subgrade", "Subgrade preparation"
        COMPACTION = "compaction", "Compaction"
        HAULAGE = "haulage", "Haulage"
        DISPOSAL = "disposal", "Spoil disposal"

    road_section = models.ForeignKey(
        RoadSection, on_delete=models.PROTECT, null=True, blank=True,
        related_name="earthwork_records",
    )
    activity = models.CharField(max_length=16, choices=Activity.choices)
    material_classification = models.CharField(max_length=100, blank=True)
    start_chainage_m = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    end_chainage_m = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    quantity_m3 = models.DecimalField(max_digits=14, decimal_places=3)
    moisture_content_pct = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    compaction_pct = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    test_reference = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["project", "code"], name="construction_earthwork_code_project"),
            models.CheckConstraint(condition=Q(quantity_m3__gt=0), name="construction_earthwork_quantity_positive"),
        ]

    def clean(self):
        super().clean()
        if self.road_section_id:
            _same_company(self, "road_section", self.road_section)
            if self.road_section.alignment.project_id != self.project_id:
                raise ValidationError({"road_section": "The road section must belong to the same project."})
        if (self.start_chainage_m is None) != (self.end_chainage_m is None):
            raise ValidationError({"end_chainage_m": "Provide both chainage bounds or neither."})
        if self.start_chainage_m is not None:
            if self.start_chainage_m < 0 or self.end_chainage_m <= self.start_chainage_m:
                raise ValidationError({"end_chainage_m": "End chainage must exceed a non-negative start chainage."})
            if self.road_section_id and (
                self.start_chainage_m < self.road_section.start_chainage_m
                or self.end_chainage_m > self.road_section.end_chainage_m
            ):
                raise ValidationError({"start_chainage_m": "Earthwork chainage must fall within the selected road section."})
        for field in ("moisture_content_pct", "compaction_pct"):
            value = getattr(self, field)
            if value is not None and not (Decimal("0") <= value <= Decimal("100")):
                raise ValidationError({field: "Percentage must be between 0 and 100."})


class PavementLayerRecord(EngineeringRecordBase):
    """Road pavement layer construction and compaction record."""

    class LayerType(models.TextChoices):
        FORMATION = "formation", "Formation"
        SUBGRADE = "subgrade", "Subgrade"
        SELECTED_FILL = "selected_fill", "Selected fill"
        SUBBASE = "subbase", "Sub-base"
        BASE = "base", "Base course"
        BINDER = "binder", "Binder course"
        SURFACE = "surface", "Wearing course"
        SHOULDER = "shoulder", "Shoulder"

    road_section = models.ForeignKey(RoadSection, on_delete=models.PROTECT, related_name="pavement_layers")
    layer_type = models.CharField(max_length=16, choices=LayerType.choices)
    material = models.CharField(max_length=120)
    start_chainage_m = models.DecimalField(max_digits=14, decimal_places=3)
    end_chainage_m = models.DecimalField(max_digits=14, decimal_places=3)
    thickness_mm = models.DecimalField(max_digits=8, decimal_places=2)
    width_m = models.DecimalField(max_digits=9, decimal_places=3)
    compaction_pct = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    test_reference = models.CharField(max_length=100, blank=True)

    class Meta:
        ordering = ["start_chainage_m", "layer_type", "code"]
        constraints = [
            models.UniqueConstraint(fields=["project", "code"], name="construction_pavement_code_project"),
            models.CheckConstraint(condition=Q(thickness_mm__gt=0), name="construction_pavement_thickness_positive"),
            models.CheckConstraint(condition=Q(width_m__gt=0), name="construction_pavement_width_positive"),
        ]

    @property
    def estimated_volume_m3(self):
        if self.start_chainage_m is None or self.end_chainage_m is None:
            return None
        return ((self.end_chainage_m - self.start_chainage_m) * self.width_m * self.thickness_mm / Decimal("1000")).quantize(Decimal("0.001"))

    def clean(self):
        super().clean()
        _same_company(self, "road_section", self.road_section)
        if self.road_section.alignment.project_id != self.project_id:
            raise ValidationError({"road_section": "The road section must belong to the same project."})
        if self.start_chainage_m < self.road_section.start_chainage_m or self.end_chainage_m > self.road_section.end_chainage_m or self.end_chainage_m <= self.start_chainage_m:
            raise ValidationError({"start_chainage_m": "Pavement chainage must be a positive range within the selected road section."})
        if self.compaction_pct is not None and not (Decimal("0") <= self.compaction_pct <= Decimal("100")):
            raise ValidationError({"compaction_pct": "Compaction must be between 0 and 100 percent."})


class BridgeRecord(EngineeringRecordBase):
    """Bridge/major structure register linked to a project location."""

    class BridgeType(models.TextChoices):
        BEAM = "beam", "Beam bridge"
        SLAB = "slab", "Slab bridge"
        BOX_GIRDER = "box_girder", "Box girder"
        ARCH = "arch", "Arch"
        SUSPENSION = "suspension", "Suspension"
        PEDESTRIAN = "pedestrian", "Pedestrian bridge"
        OTHER = "other", "Other"

    class FoundationType(models.TextChoices):
        SPREAD = "spread", "Spread footing"
        PILE = "pile", "Piled foundation"
        CAISSON = "caisson", "Caisson"
        OTHER = "other", "Other"

    engineering_location = models.ForeignKey(
        EngineeringLocation, on_delete=models.PROTECT, null=True, blank=True,
        related_name="bridge_records",
    )
    name = models.CharField(max_length=200)
    bridge_type = models.CharField(max_length=16, choices=BridgeType.choices)
    foundation_type = models.CharField(max_length=12, choices=FoundationType.choices, blank=True)
    superstructure_type = models.CharField(max_length=100, blank=True)
    span_count = models.PositiveSmallIntegerField(default=1)
    total_length_m = models.DecimalField(max_digits=10, decimal_places=3)
    deck_width_m = models.DecimalField(max_digits=8, decimal_places=3, null=True, blank=True)
    chainage_m = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)

    class Meta:
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(fields=["project", "code"], name="construction_bridge_code_project"),
            models.CheckConstraint(condition=Q(total_length_m__gt=0), name="construction_bridge_length_positive"),
            models.CheckConstraint(condition=Q(span_count__gte=1), name="construction_bridge_span_positive"),
        ]

    def clean(self):
        super().clean()
        if self.engineering_location_id:
            _same_company(self, "engineering_location", self.engineering_location)
            if self.engineering_location.project_id != self.project_id:
                raise ValidationError({"engineering_location": "The location must belong to the same project."})
        if self.deck_width_m is not None and self.deck_width_m <= 0:
            raise ValidationError({"deck_width_m": "Deck width must be greater than zero."})
        if self.chainage_m is not None and self.chainage_m < 0:
            raise ValidationError({"chainage_m": "Chainage cannot be negative."})


class DrainageRecord(EngineeringRecordBase):
    """Drainage asset register for highway and civil infrastructure projects."""

    class DrainageType(models.TextChoices):
        SIDE_DRAIN = "side_drain", "Side drain"
        CULVERT = "culvert", "Culvert"
        BOX_CULVERT = "box_culvert", "Box culvert"
        PIPE_CULVERT = "pipe_culvert", "Pipe culvert"
        CHANNEL = "channel", "Open channel"
        CATCHPIT = "catchpit", "Catchpit"
        MANHOLE = "manhole", "Manhole"
        OUTFALL = "outfall", "Outfall"

    class FlowDirection(models.TextChoices):
        LEFT = "left", "Left"
        RIGHT = "right", "Right"
        BOTH = "both", "Both sides"
        CROSS = "cross", "Cross drainage"
        LONGITUDINAL = "longitudinal", "Longitudinal"

    road_section = models.ForeignKey(
        RoadSection, on_delete=models.PROTECT, null=True, blank=True,
        related_name="drainage_records",
    )
    engineering_location = models.ForeignKey(
        EngineeringLocation, on_delete=models.PROTECT, null=True, blank=True,
        related_name="drainage_records",
    )
    drainage_type = models.CharField(max_length=16, choices=DrainageType.choices)
    material = models.CharField(max_length=100, blank=True)
    flow_direction = models.CharField(max_length=16, choices=FlowDirection.choices, blank=True)
    start_chainage_m = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    end_chainage_m = models.DecimalField(max_digits=14, decimal_places=3, null=True, blank=True)
    length_m = models.DecimalField(max_digits=10, decimal_places=3, null=True, blank=True)
    width_mm = models.DecimalField(max_digits=9, decimal_places=2, null=True, blank=True)
    depth_mm = models.DecimalField(max_digits=9, decimal_places=2, null=True, blank=True)
    diameter_mm = models.DecimalField(max_digits=9, decimal_places=2, null=True, blank=True)
    invert_level_in_m = models.DecimalField(max_digits=12, decimal_places=3, null=True, blank=True)
    invert_level_out_m = models.DecimalField(max_digits=12, decimal_places=3, null=True, blank=True)

    class Meta:
        ordering = ["code"]
        constraints = [
            models.UniqueConstraint(fields=["project", "code"], name="construction_drainage_code_project"),
        ]

    def clean(self):
        super().clean()
        for field in ("road_section", "engineering_location"):
            related = getattr(self, field, None)
            if related is None:
                continue
            _same_company(self, field, related)
            related_project_id = related.alignment.project_id if field == "road_section" else related.project_id
            if related_project_id != self.project_id:
                raise ValidationError({field: "This reference must belong to the same project."})
        if (self.start_chainage_m is None) != (self.end_chainage_m is None):
            raise ValidationError({"end_chainage_m": "Provide both chainage bounds or neither."})
        if self.start_chainage_m is not None and (
            self.start_chainage_m < 0 or self.end_chainage_m <= self.start_chainage_m
        ):
            raise ValidationError({"end_chainage_m": "End chainage must exceed a non-negative start chainage."})
        if self.road_section_id and self.start_chainage_m is not None and (
            self.start_chainage_m < self.road_section.start_chainage_m
            or self.end_chainage_m > self.road_section.end_chainage_m
        ):
            raise ValidationError({"start_chainage_m": "Drainage chainage must fall within the selected road section."})
        if self.length_m is not None and self.length_m <= 0:
            raise ValidationError({"length_m": "Length must be greater than zero."})
        if self.drainage_type == self.DrainageType.PIPE_CULVERT and (self.diameter_mm is None or self.diameter_mm <= 0):
            raise ValidationError({"diameter_mm": "A pipe culvert requires a positive diameter."})
        if self.drainage_type in {self.DrainageType.SIDE_DRAIN, self.DrainageType.BOX_CULVERT, self.DrainageType.CHANNEL}:
            if self.width_mm is None or self.width_mm <= 0 or self.depth_mm is None or self.depth_mm <= 0:
                raise ValidationError({"width_mm": "This drainage type requires positive width and depth."})
