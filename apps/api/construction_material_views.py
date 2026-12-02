"""HTTP API for project-site material requests, fulfilments and returns."""
from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.services import has_permission
from apps.construction.material_models import (
    ProjectSiteStore, SiteMaterialFulfilment, SiteMaterialFulfilmentLine,
    SiteMaterialRequest, SiteMaterialRequestLine, SiteMaterialReturn,
    SiteMaterialReturnLine,
)
from apps.construction.material_services import (
    approve_material_request, create_material_request, fulfil_material_request,
    reject_material_request, return_materials, submit_material_request,
    update_material_request,
)
from apps.construction.models import BillItem, ProjectSite
from apps.core.tenancy import get_current_org_id
from apps.inventory.models import InventoryItem, Store, StoreUserAccess
from apps.organizations.models import Organization


def _has(user, code):
    return has_permission(user, code, organization_id=get_current_org_id())


def _site_queryset(user):
    rows = ProjectSite.objects.select_related("project", "site_manager")
    if (
        _has(user, "construction.site.view_all")
        or _has(user, "construction.site.manage")
        or _has(user, "construction.project.manage")
    ):
        return rows
    return rows.filter(site_manager=user)


def _can_write_site(site, user):
    return (
        _has(user, "construction.site.manage")
        or _has(user, "construction.project.manage")
        or site.site_manager_id == user.pk
    )


def _can_store(user, store):
    if _has(user, "inventory.store.manage"):
        return True
    return StoreUserAccess.objects.filter(
        store=store, user=user, can_view=True
    ).exists()


def _error(exc):
    if isinstance(exc, DjangoValidationError):
        detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
        return Response({"error": {"details": detail}}, status=status.HTTP_400_BAD_REQUEST)
    if isinstance(exc, IntegrityError):
        return Response(
            {"error": {"details": ["The request conflicts with an existing material or stock record."]}},
            status=status.HTTP_409_CONFLICT,
        )
    raise exc


def _run(call):
    try:
        with transaction.atomic():
            return call(), None
    except (DjangoValidationError, IntegrityError) as exc:
        return None, _error(exc)


class MaterialRequestLineInputSerializer(serializers.Serializer):
    item = serializers.UUIDField()
    boq_item = serializers.UUIDField(required=False, allow_null=True)
    requested_quantity = serializers.DecimalField(max_digits=20, decimal_places=6, min_value=Decimal("0.000001"))


class MaterialRequestCreateSerializer(serializers.Serializer):
    store = serializers.UUIDField()
    request_date = serializers.DateField(required=False)
    required_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True)
    lines = MaterialRequestLineInputSerializer(many=True, allow_empty=False)


class MaterialRequestLineReadSerializer(serializers.ModelSerializer):
    item_sku = serializers.CharField(source="item.sku", read_only=True)
    item_name = serializers.CharField(source="item.name", read_only=True)
    boq_item_no = serializers.CharField(source="boq_item.item_no", read_only=True, allow_null=True)
    issued_quantity = serializers.DecimalField(max_digits=20, decimal_places=6, read_only=True)
    returned_quantity = serializers.DecimalField(max_digits=20, decimal_places=6, read_only=True)
    outstanding_quantity = serializers.DecimalField(max_digits=20, decimal_places=6, read_only=True)
    net_issued_quantity = serializers.DecimalField(max_digits=20, decimal_places=6, read_only=True)

    class Meta:
        model = SiteMaterialRequestLine
        fields = [
            "id", "item", "item_sku", "item_name", "boq_item", "boq_item_no",
            "requested_quantity", "approved_quantity", "issued_quantity",
            "returned_quantity", "outstanding_quantity", "net_issued_quantity",
        ]


class MaterialRequestUpdateSerializer(serializers.Serializer):
    store = serializers.UUIDField(required=False)
    request_date = serializers.DateField(required=False)
    required_date = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(required=False, allow_blank=True)
    lines = MaterialRequestLineInputSerializer(many=True, required=False, allow_empty=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("Provide at least one field to update.")
        return attrs


class MaterialRequestReadSerializer(serializers.ModelSerializer):
    site_code = serializers.CharField(source="site.site_code", read_only=True)
    project_code = serializers.CharField(source="site.project.code", read_only=True)
    store_code = serializers.CharField(source="store.code", read_only=True)
    lines = MaterialRequestLineReadSerializer(many=True, read_only=True)

    class Meta:
        model = SiteMaterialRequest
        fields = [
            "id", "request_number", "site", "site_code", "project_code",
            "store", "store_code", "request_date", "required_date", "requested_by",
            "status", "submitted_by", "submitted_at", "approved_by", "approved_at",
            "rejected_by", "rejected_at",
            "decision_notes", "notes", "lines", "created_at", "updated_at",
        ]


class MaterialApprovalLineSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    approved_quantity = serializers.DecimalField(max_digits=20, decimal_places=6, min_value=Decimal("0"))


class MaterialApprovalSerializer(serializers.Serializer):
    lines = MaterialApprovalLineSerializer(many=True, required=False)
    notes = serializers.CharField(required=False, allow_blank=True)


class MaterialDecisionSerializer(serializers.Serializer):
    reason = serializers.CharField()


class MaterialActionLineSerializer(serializers.Serializer):
    request_line = serializers.UUIDField()
    quantity = serializers.DecimalField(max_digits=20, decimal_places=6, min_value=Decimal("0.000001"))


class MaterialFulfilmentCreateSerializer(serializers.Serializer):
    idempotency_key = serializers.CharField(max_length=80)
    fulfilment_date = serializers.DateField(required=False)
    reference = serializers.CharField(max_length=100, required=False, allow_blank=True)
    lines = MaterialActionLineSerializer(many=True, allow_empty=False)


class MaterialReturnCreateSerializer(serializers.Serializer):
    idempotency_key = serializers.CharField(max_length=80)
    return_date = serializers.DateField(required=False)
    reference = serializers.CharField(max_length=100, required=False, allow_blank=True)
    lines = MaterialActionLineSerializer(many=True, allow_empty=False)


class ProjectSiteStoreSerializer(serializers.ModelSerializer):
    store_code = serializers.CharField(source="store.code", read_only=True)
    store_name = serializers.CharField(source="store.name", read_only=True)

    class Meta:
        model = ProjectSiteStore
        fields = ["id", "site", "store", "store_code", "store_name", "is_default", "is_active"]
        read_only_fields = ["id", "site", "store_code", "store_name", "is_active"]


class ProjectSiteStoreCreateSerializer(serializers.Serializer):
    store = serializers.UUIDField()
    is_default = serializers.BooleanField(required=False, default=False)


class ProjectSiteListSerializer(serializers.ModelSerializer):
    project_code = serializers.CharField(source="project.code", read_only=True)
    project_name = serializers.CharField(source="project.name", read_only=True)
    stores = serializers.SerializerMethodField()

    class Meta:
        model = ProjectSite
        fields = [
            "id", "project", "project_code", "project_name", "site_code", "name",
            "site_type", "status", "site_manager", "stores",
        ]

    def get_stores(self, obj):
        assignments = [row for row in obj.store_assignments.all() if row.is_active]
        return [
            {
                "id": str(assignment.store_id),
                "code": assignment.store.code,
                "name": assignment.store.name,
                "is_default": assignment.is_default,
            }
            for assignment in assignments
        ]


class ProjectSiteListView(APIView):
    """List sites visible to the current user, including Site Managers' assignments."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _has(request.user, "construction.site.view"):
            return Response(status=403)
        rows = _site_queryset(request.user).select_related("project", "site_manager").prefetch_related(
            "store_assignments__store"
        )
        return Response(ProjectSiteListSerializer(rows, many=True).data)


class ProjectSiteStoresView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, site_id):
        if not _has(request.user, "construction.material_request.view"):
            return Response(status=403)
        site = _site_queryset(request.user).filter(pk=site_id).first()
        if site is None:
            return Response(status=404)
        rows = ProjectSiteStore.objects.filter(site=site, is_active=True).select_related("store")
        return Response(ProjectSiteStoreSerializer(rows, many=True).data)

    def post(self, request, site_id):
        if not _has(request.user, "construction.site_store.manage"):
            return Response(status=403)
        site = ProjectSite.objects.filter(pk=site_id).first()
        if site is None:
            return Response(status=404)
        serializer = ProjectSiteStoreCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        store = Store.objects.filter(
            pk=serializer.validated_data["store"], is_active=True,
            store_type=Store.StoreType.PROJECT_SITE,
        ).first()
        if store is None:
            return Response({"error": {"message": "An active project-site store was not found."}}, status=404)
        assignment, error = _run(lambda: ProjectSiteStore.objects.create(
            site=site, store=store,
            is_default=serializer.validated_data["is_default"],
        ))
        return error or Response(ProjectSiteStoreSerializer(assignment).data, status=201)


class SiteMaterialRequestListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, site_id):
        if not _has(request.user, "construction.material_request.view"):
            return Response(status=403)
        site = _site_queryset(request.user).filter(pk=site_id).first()
        if site is None:
            return Response(status=404)
        rows = SiteMaterialRequest.objects.filter(site=site).select_related(
            "site", "site__project", "store"
        ).prefetch_related("lines", "lines__item", "lines__boq_item")
        return Response(MaterialRequestReadSerializer(rows, many=True).data)

    def post(self, request, site_id):
        if not _has(request.user, "construction.material_request.create"):
            return Response(status=403)
        site = _site_queryset(request.user).filter(pk=site_id).first()
        if site is None or not _can_write_site(site, request.user):
            return Response(status=404)
        serializer = MaterialRequestCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        store = Store.objects.filter(pk=data["store"], is_active=True).first()
        if store is None:
            return Response({"error": {"message": "The selected store is unavailable."}}, status=404)
        lines = []
        for row in data["lines"]:
            item = InventoryItem.objects.filter(pk=row["item"], is_active=True).first()
            if item is None:
                return Response({"error": {"message": "An active inventory item was not found."}}, status=404)
            boq_item = None
            if row.get("boq_item"):
                boq_item = BillItem.objects.filter(pk=row["boq_item"], project=site.project).first()
                if boq_item is None:
                    return Response({"error": {"message": "The BOQ item is not part of this site's project."}}, status=404)
            lines.append({
                "item": item, "boq_item": boq_item,
                "requested_quantity": row["requested_quantity"],
            })
        organization = Organization.objects.get(pk=get_current_org_id())
        created, error = _run(lambda: create_material_request(
            organization, site=site, store=store, requested_by=request.user,
            request_date=data.get("request_date"), required_date=data.get("required_date"),
            notes=data.get("notes", ""), lines=lines,
        ))
        if error:
            return error
        created = SiteMaterialRequest.objects.select_related(
            "site", "site__project", "store"
        ).prefetch_related("lines", "lines__item", "lines__boq_item").get(pk=created.pk)
        return Response(MaterialRequestReadSerializer(created).data, status=201)


class MaterialRequestQueueView(APIView):
    """Store-keeper queue limited to stores the user is assigned to manage."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not (
            _has(request.user, "construction.material_request.view")
            and (
                _has(request.user, "construction.material_request.fulfil")
                or _has(request.user, "inventory.store.manage")
            )
        ):
            return Response(status=403)
        stores = Store.objects.all()
        if not _has(request.user, "inventory.store.manage"):
            stores = stores.filter(user_access__user=request.user, user_access__can_view=True)
        rows = SiteMaterialRequest.objects.filter(
            store__in=stores,
            status__in=[
                SiteMaterialRequest.Status.SUBMITTED,
                SiteMaterialRequest.Status.APPROVED,
                SiteMaterialRequest.Status.PARTIALLY_FULFILLED,
            ],
        ).select_related("site", "site__project", "store").prefetch_related(
            "lines", "lines__item", "lines__boq_item"
        )
        return Response(MaterialRequestReadSerializer(rows, many=True).data)


class MaterialRequestDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        if not _has(request.user, "construction.material_request.create"):
            return Response(status=403)
        row = SiteMaterialRequest.objects.filter(
            pk=pk, site__in=_site_queryset(request.user)
        ).select_related("site", "store").first()
        if row is None or not _can_write_site(row.site, request.user):
            return Response(status=404)
        serializer = MaterialRequestUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        store = None
        if "store" in data:
            store = Store.objects.filter(
                pk=data["store"], is_active=True,
                store_type=Store.StoreType.PROJECT_SITE,
            ).first()
            if store is None:
                return Response({"error": {"message": "The selected project-site store is unavailable."}}, status=404)
        lines = None
        if "lines" in data:
            lines = []
            for line in data["lines"]:
                item = InventoryItem.objects.filter(pk=line["item"], is_active=True).first()
                if item is None:
                    return Response({"error": {"message": "An active inventory item was not found."}}, status=404)
                boq_item = None
                if line.get("boq_item"):
                    boq_item = BillItem.objects.filter(
                        pk=line["boq_item"], project=row.site.project
                    ).first()
                    if boq_item is None:
                        return Response({"error": {"message": "The BOQ item is not part of this site's project."}}, status=404)
                lines.append({
                    "item": item, "boq_item": boq_item,
                    "requested_quantity": line["requested_quantity"],
                })
        saved, error = _run(lambda: update_material_request(
            pk, store=store, request_date=data.get("request_date"),
            required_date=data.get("required_date"),
            update_required_date="required_date" in data,
            notes=data.get("notes"), update_notes="notes" in data,
            lines=lines,
        ))
        if error:
            return error
        saved = SiteMaterialRequest.objects.select_related(
            "site", "site__project", "store"
        ).prefetch_related("lines", "lines__item", "lines__boq_item").get(pk=saved.pk)
        return Response(MaterialRequestReadSerializer(saved).data)

    def get(self, request, pk):
        if not _has(request.user, "construction.material_request.view"):
            return Response(status=403)
        row = SiteMaterialRequest.objects.filter(
            pk=pk, site__in=_site_queryset(request.user)
        ).select_related("site", "site__project", "store").prefetch_related(
            "lines", "lines__item", "lines__boq_item"
        ).first()
        return Response(MaterialRequestReadSerializer(row).data) if row else Response(status=404)


class MaterialRequestSubmitView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not _has(request.user, "construction.material_request.create"):
            return Response(status=403)
        row = SiteMaterialRequest.objects.filter(pk=pk, site__in=_site_queryset(request.user)).first()
        if row is None or not _can_write_site(row.site, request.user):
            return Response(status=404)
        saved, error = _run(lambda: submit_material_request(pk, submitted_by=request.user))
        if error:
            return error
        return Response(MaterialRequestReadSerializer(saved).data)


class MaterialRequestApproveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not _has(request.user, "construction.material_request.approve"):
            return Response(status=403)
        row = SiteMaterialRequest.objects.filter(pk=pk).first()
        if row is None:
            return Response(status=404)
        serializer = MaterialApprovalSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        quantities = {
            str(line["id"]): line["approved_quantity"]
            for line in serializer.validated_data.get("lines", [])
        }
        saved, error = _run(lambda: approve_material_request(
            pk, approved_by=request.user, approved_quantities=quantities,
            notes=serializer.validated_data.get("notes", ""),
        ))
        if error:
            return error
        return Response(MaterialRequestReadSerializer(saved).data)


class MaterialRequestRejectView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not _has(request.user, "construction.material_request.approve"):
            return Response(status=403)
        row = SiteMaterialRequest.objects.filter(pk=pk).first()
        if row is None:
            return Response(status=404)
        serializer = MaterialDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        saved, error = _run(lambda: reject_material_request(
            pk, rejected_by=request.user, reason=serializer.validated_data["reason"]
        ))
        if error:
            return error
        return Response(MaterialRequestReadSerializer(saved).data)


class MaterialFulfilmentLineReadSerializer(serializers.ModelSerializer):
    item_sku = serializers.CharField(source="request_line.item.sku", read_only=True)

    class Meta:
        model = SiteMaterialFulfilmentLine
        fields = ["id", "request_line", "item_sku", "quantity", "stock_movement_line"]


class MaterialFulfilmentReadSerializer(serializers.ModelSerializer):
    lines = MaterialFulfilmentLineReadSerializer(many=True, read_only=True)

    class Meta:
        model = SiteMaterialFulfilment
        fields = [
            "id", "request", "idempotency_key", "reference", "stock_movement",
            "fulfilled_by", "fulfilled_at", "lines",
        ]


class MaterialReturnLineReadSerializer(serializers.ModelSerializer):
    item_sku = serializers.CharField(source="request_line.item.sku", read_only=True)

    class Meta:
        model = SiteMaterialReturnLine
        fields = ["id", "request_line", "item_sku", "quantity", "stock_movement_line"]


class MaterialReturnReadSerializer(serializers.ModelSerializer):
    lines = MaterialReturnLineReadSerializer(many=True, read_only=True)

    class Meta:
        model = SiteMaterialReturn
        fields = [
            "id", "request", "idempotency_key", "reference", "stock_movement",
            "returned_by", "returned_at", "lines",
        ]


class MaterialRequestFulfilView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        if not _has(request.user, "construction.material_request.view"):
            return Response(status=403)
        row = SiteMaterialRequest.objects.select_related("site", "store").filter(pk=pk).first()
        if row is None or not (
            _site_queryset(request.user).filter(pk=row.site_id).exists()
            or _can_store(request.user, row.store)
        ):
            return Response(status=404)
        records = SiteMaterialFulfilment.objects.filter(request=row).prefetch_related(
            "lines", "lines__request_line", "lines__request_line__item"
        )
        return Response(MaterialFulfilmentReadSerializer(records, many=True).data)

    def post(self, request, pk):
        if not _has(request.user, "construction.material_request.fulfil"):
            return Response(status=403)
        row = SiteMaterialRequest.objects.select_related("store").filter(pk=pk).first()
        if row is None or not _can_store(request.user, row.store):
            return Response(status=404)
        serializer = MaterialFulfilmentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        saved, error = _run(lambda: fulfil_material_request(
            pk, fulfilled_by=request.user, idempotency_key=data["idempotency_key"],
            fulfilment_date=data.get("fulfilment_date"), reference=data.get("reference", ""),
            lines=data["lines"],
        ))
        if error:
            return error
        return Response({
            "id": str(saved.pk), "request": str(saved.request_id),
            "reference": saved.reference, "stock_movement": str(saved.stock_movement_id),
            "fulfilled_by": str(saved.fulfilled_by_id), "fulfilled_at": saved.fulfilled_at,
            "lines": [{
                "request_line": str(line.request_line_id), "quantity": str(line.quantity),
                "stock_movement_line": str(line.stock_movement_line_id),
            } for line in saved.lines.all()],
        }, status=201)


class MaterialRequestReturnView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        if not _has(request.user, "construction.material_request.view"):
            return Response(status=403)
        row = SiteMaterialRequest.objects.select_related("site", "store").filter(pk=pk).first()
        if row is None or not (
            _site_queryset(request.user).filter(pk=row.site_id).exists()
            or _can_store(request.user, row.store)
        ):
            return Response(status=404)
        records = SiteMaterialReturn.objects.filter(request=row).prefetch_related(
            "lines", "lines__request_line", "lines__request_line__item"
        )
        return Response(MaterialReturnReadSerializer(records, many=True).data)

    def post(self, request, pk):
        if not _has(request.user, "construction.material_return.create"):
            return Response(status=403)
        row = SiteMaterialRequest.objects.select_related("site", "store").filter(pk=pk).first()
        if row is None or not (
            _can_write_site(row.site, request.user) or _can_store(request.user, row.store)
        ):
            return Response(status=404)
        serializer = MaterialReturnCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        saved, error = _run(lambda: return_materials(
            pk, returned_by=request.user, idempotency_key=data["idempotency_key"],
            return_date=data.get("return_date"), reference=data.get("reference", ""),
            lines=data["lines"],
        ))
        if error:
            return error
        return Response({
            "id": str(saved.pk), "request": str(saved.request_id),
            "reference": saved.reference, "stock_movement": str(saved.stock_movement_id),
            "returned_by": str(saved.returned_by_id), "returned_at": saved.returned_at,
            "lines": [{
                "request_line": str(line.request_line_id), "quantity": str(line.quantity),
                "stock_movement_line": str(line.stock_movement_line_id),
            } for line in saved.lines.all()],
        }, status=201)
