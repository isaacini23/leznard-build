"""Engineering project structure API. All records remain tenant scoped."""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.drf import require
from apps.construction.models import (
    EngineeringLocation, Project, ProjectSite, RoadAlignment, RoadSection,
    UnitOfMeasure, WorkBreakdownItem, WorkPackage, EarthworkRecord,
    PavementLayerRecord, BridgeRecord, DrainageRecord,
)


def _save(call):
    try:
        with transaction.atomic():
            return call(), None
    except DjangoValidationError as exc:
        detail = getattr(exc, "message_dict", None) or getattr(exc, "messages", [str(exc)])
        return None, Response({"error": {"details": detail}}, status=400)
    except IntegrityError:
        return None, Response(
            {"error": {"details": ["A record with these details already exists."]}},
            status=status.HTTP_409_CONFLICT,
        )


class _EngineeringAPIView(APIView):
    def get_permissions(self):
        code = "construction.engineering.structure.view" if self.request.method == "GET" else "construction.engineering.structure.manage"
        return [IsAuthenticated(), require(code)()]


class UnitOfMeasureSerializer(serializers.ModelSerializer):
    class Meta:
        model = UnitOfMeasure
        fields = ["id", "code", "name", "dimension", "decimal_places", "is_active"]
        read_only_fields = ["id"]


class WorkBreakdownSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkBreakdownItem
        fields = ["id", "project", "parent", "code", "name", "description", "sequence", "is_active"]
        read_only_fields = ["id", "project"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["parent"].queryset = WorkBreakdownItem.objects.all()


class WorkPackageSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkPackage
        fields = ["id", "project", "site", "wbs_item", "parent", "code", "name", "description",
                  "status", "start_date", "end_date"]
        read_only_fields = ["id", "project"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["site"].queryset = ProjectSite.objects.all()
        self.fields["wbs_item"].queryset = WorkBreakdownItem.objects.all()
        self.fields["parent"].queryset = WorkPackage.objects.all()


class RoadAlignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = RoadAlignment
        fields = ["id", "project", "site", "code", "name", "start_chainage_m", "end_chainage_m", "description"]
        read_only_fields = ["id", "project"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["site"].queryset = ProjectSite.objects.all()


class RoadSectionSerializer(serializers.ModelSerializer):
    alignment = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = RoadSection
        fields = ["id", "alignment", "code", "name", "start_chainage_m", "end_chainage_m",
                  "start_station", "end_station", "description"]
        read_only_fields = ["id", "alignment"]


class EngineeringLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = EngineeringLocation
        fields = ["id", "project", "site", "parent", "alignment", "road_section", "code", "name",
                  "location_type", "start_chainage_m", "end_chainage_m", "description"]
        read_only_fields = ["id", "project"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["site"].queryset = ProjectSite.objects.all()
        self.fields["parent"].queryset = EngineeringLocation.objects.all()
        self.fields["alignment"].queryset = RoadAlignment.objects.all()
        self.fields["road_section"].queryset = RoadSection.objects.all()


class _ProjectCollection(_EngineeringAPIView):
    serializer_class = None
    model = None

    def get(self, request, project_id):
        project = Project.objects.filter(pk=project_id).first()
        if project is None:
            return Response(status=404)
        rows = self.model.objects.filter(project=project)
        return Response(self.serializer_class(rows, many=True).data)

    def post(self, request, project_id):
        project = Project.objects.filter(pk=project_id).first()
        if project is None:
            return Response(status=404)
        serializer = self.serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        obj, error = _save(lambda: serializer.save(project=project))
        return error or Response(self.serializer_class(obj).data, status=status.HTTP_201_CREATED)


class WorkBreakdownListView(_ProjectCollection):
    serializer_class, model = WorkBreakdownSerializer, WorkBreakdownItem


class WorkPackageListView(_ProjectCollection):
    serializer_class, model = WorkPackageSerializer, WorkPackage


class RoadAlignmentListView(_ProjectCollection):
    serializer_class, model = RoadAlignmentSerializer, RoadAlignment


class EngineeringLocationListView(_ProjectCollection):
    serializer_class, model = EngineeringLocationSerializer, EngineeringLocation


class _DetailView(_EngineeringAPIView):
    serializer_class = None
    model = None

    def get(self, request, pk):
        obj = self.model.objects.filter(pk=pk).first()
        return Response(self.serializer_class(obj).data) if obj else Response(status=404)

    def patch(self, request, pk):
        obj = self.model.objects.filter(pk=pk).first()
        if obj is None:
            return Response(status=404)
        serializer = self.serializer_class(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        saved, error = _save(serializer.save)
        return error or Response(self.serializer_class(saved).data)


class WorkBreakdownDetailView(_DetailView):
    serializer_class, model = WorkBreakdownSerializer, WorkBreakdownItem


class WorkPackageDetailView(_DetailView):
    serializer_class, model = WorkPackageSerializer, WorkPackage


class RoadAlignmentDetailView(_DetailView):
    serializer_class, model = RoadAlignmentSerializer, RoadAlignment


class EngineeringLocationDetailView(_DetailView):
    serializer_class, model = EngineeringLocationSerializer, EngineeringLocation


class RoadSectionsView(_EngineeringAPIView):
    def get(self, request, alignment_id):
        alignment = RoadAlignment.objects.filter(pk=alignment_id).first()
        if alignment is None:
            return Response(status=404)
        return Response(RoadSectionSerializer(RoadSection.objects.filter(alignment=alignment), many=True).data)

    def post(self, request, alignment_id):
        alignment = RoadAlignment.objects.filter(pk=alignment_id).first()
        if alignment is None:
            return Response(status=404)
        serializer = RoadSectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        section, error = _save(lambda: serializer.save(alignment=alignment))
        return error or Response(RoadSectionSerializer(section).data, status=status.HTTP_201_CREATED)


class RoadSectionDetailView(_DetailView):
    serializer_class, model = RoadSectionSerializer, RoadSection


class UnitOfMeasureListView(_EngineeringAPIView):
    def get(self, request):
        return Response(UnitOfMeasureSerializer(UnitOfMeasure.objects.all(), many=True).data)

    def post(self, request):
        serializer = UnitOfMeasureSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        unit, error = _save(serializer.save)
        return error or Response(UnitOfMeasureSerializer(unit).data, status=status.HTTP_201_CREATED)


class UnitOfMeasureDetailView(_DetailView):
    serializer_class, model = UnitOfMeasureSerializer, UnitOfMeasure


class _TechnicalRecordSerializer(serializers.ModelSerializer):
    project = serializers.PrimaryKeyRelatedField(read_only=True)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if "site" in self.fields:
            self.fields["site"].queryset = ProjectSite.objects.all()
        if "road_section" in self.fields:
            self.fields["road_section"].queryset = RoadSection.objects.all()
        if "engineering_location" in self.fields:
            self.fields["engineering_location"].queryset = EngineeringLocation.objects.all()


class EarthworkRecordSerializer(_TechnicalRecordSerializer):
    class Meta:
        model = EarthworkRecord
        fields = [
            "id", "project", "site", "road_section", "code", "activity", "material_classification",
            "start_chainage_m", "end_chainage_m", "quantity_m3", "moisture_content_pct",
            "compaction_pct", "test_reference", "status", "remarks", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "project", "created_at", "updated_at"]


class PavementLayerRecordSerializer(_TechnicalRecordSerializer):
    class Meta:
        model = PavementLayerRecord
        fields = [
            "id", "project", "site", "road_section", "code", "layer_type", "material",
            "start_chainage_m", "end_chainage_m", "thickness_mm", "width_m",
            "estimated_volume_m3", "compaction_pct", "test_reference", "status",
            "remarks", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "project", "estimated_volume_m3", "created_at", "updated_at"]


class BridgeRecordSerializer(_TechnicalRecordSerializer):
    class Meta:
        model = BridgeRecord
        fields = [
            "id", "project", "site", "engineering_location", "code", "name", "bridge_type",
            "foundation_type", "superstructure_type", "span_count", "total_length_m",
            "deck_width_m", "chainage_m", "status", "remarks", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "project", "created_at", "updated_at"]


class DrainageRecordSerializer(_TechnicalRecordSerializer):
    class Meta:
        model = DrainageRecord
        fields = [
            "id", "project", "site", "road_section", "engineering_location", "code",
            "drainage_type", "material", "flow_direction", "start_chainage_m", "end_chainage_m",
            "length_m", "width_mm", "depth_mm", "diameter_mm", "invert_level_in_m",
            "invert_level_out_m", "status", "remarks", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "project", "created_at", "updated_at"]


class EarthworkRecordListView(_ProjectCollection):
    serializer_class, model = EarthworkRecordSerializer, EarthworkRecord


class PavementLayerRecordListView(_ProjectCollection):
    serializer_class, model = PavementLayerRecordSerializer, PavementLayerRecord


class BridgeRecordListView(_ProjectCollection):
    serializer_class, model = BridgeRecordSerializer, BridgeRecord


class DrainageRecordListView(_ProjectCollection):
    serializer_class, model = DrainageRecordSerializer, DrainageRecord


class EarthworkRecordDetailView(_DetailView):
    serializer_class, model = EarthworkRecordSerializer, EarthworkRecord


class PavementLayerRecordDetailView(_DetailView):
    serializer_class, model = PavementLayerRecordSerializer, PavementLayerRecord


class BridgeRecordDetailView(_DetailView):
    serializer_class, model = BridgeRecordSerializer, BridgeRecord


class DrainageRecordDetailView(_DetailView):
    serializer_class, model = DrainageRecordSerializer, DrainageRecord

