from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.services import has_permission
from apps.core.tenancy import get_current_org_id
from apps.api.pagination import paginate_queryset

from .models import (
    InventoryItem, MaterialCategory, Store, StoreLocation, StoreUserAccess,
    UnitConversion, UnitOfMeasure,
)
from .permissions import InventoryPermission
from .serializers import (
    InventoryItemSerializer, MaterialCategorySerializer, StoreLocationSerializer,
    StoreSerializer, StoreUserAccessSerializer, UnitConversionSerializer,
    UnitOfMeasureSerializer,
)


def _has(user, code):
    return has_permission(user, code, organization_id=get_current_org_id())


def _error_response(exc):
    if isinstance(exc, DjangoValidationError):
        detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
        return Response({"error": {"details": detail}}, status=status.HTTP_400_BAD_REQUEST)
    if isinstance(exc, IntegrityError):
        return Response(
            {"error": {"message": "The record conflicts with an existing inventory record."}},
            status=status.HTTP_409_CONFLICT,
        )
    raise exc


class InventoryAPIView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {}

    def save_serializer(self, serializer, **kwargs):
        try:
            with transaction.atomic():
                return serializer.save(**kwargs)
        except (DjangoValidationError, IntegrityError) as exc:
            return _error_response(exc)


class CatalogueListCreateView(InventoryAPIView):
    model = None
    serializer_class = None
    permission_map = {"GET": None, "POST": None}

    def get_queryset(self):
        return self.model.objects.all()

    def get(self, request):
        rows = self.get_queryset()
        return paginate_queryset(request, rows, self.serializer_class)

    def post(self, request):
        serializer = self.serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        saved = self.save_serializer(serializer)
        if isinstance(saved, Response):
            return saved
        return Response(self.serializer_class(saved).data, status=status.HTTP_201_CREATED)


class CatalogueDetailView(InventoryAPIView):
    model = None
    serializer_class = None
    permission_map = {"GET": None, "PATCH": None}

    def get_object(self, pk):
        return self.model.objects.filter(pk=pk).first()

    def get(self, request, pk):
        obj = self.get_object(pk)
        if obj is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(self.serializer_class(obj).data)

    def patch(self, request, pk):
        obj = self.get_object(pk)
        if obj is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        serializer = self.serializer_class(obj, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        saved = self.save_serializer(serializer)
        if isinstance(saved, Response):
            return saved
        return Response(self.serializer_class(saved).data)


class CategoryListView(CatalogueListCreateView):
    model = MaterialCategory
    serializer_class = MaterialCategorySerializer
    permission_map = {"GET": "inventory.category.view", "POST": "inventory.category.manage"}


class CategoryDetailView(CatalogueDetailView):
    model = MaterialCategory
    serializer_class = MaterialCategorySerializer
    permission_map = {"GET": "inventory.category.view", "PATCH": "inventory.category.manage"}


class ItemListView(CatalogueListCreateView):
    model = InventoryItem
    serializer_class = InventoryItemSerializer
    permission_map = {"GET": "inventory.item.view", "POST": "inventory.item.manage"}

    def get_queryset(self):
        return self.model.objects.select_related("category", "base_unit").all()


class ItemDetailView(CatalogueDetailView):
    model = InventoryItem
    serializer_class = InventoryItemSerializer
    permission_map = {"GET": "inventory.item.view", "PATCH": "inventory.item.manage"}

    def get_object(self, pk):
        return self.model.objects.select_related("category", "base_unit").filter(pk=pk).first()


class UnitListView(CatalogueListCreateView):
    model = UnitOfMeasure
    serializer_class = UnitOfMeasureSerializer
    permission_map = {"GET": "inventory.unit.view", "POST": "inventory.unit.manage"}


class UnitDetailView(CatalogueDetailView):
    model = UnitOfMeasure
    serializer_class = UnitOfMeasureSerializer
    permission_map = {"GET": "inventory.unit.view", "PATCH": "inventory.unit.manage"}


class UnitConversionListView(CatalogueListCreateView):
    model = UnitConversion
    serializer_class = UnitConversionSerializer
    permission_map = {
        "GET": "inventory.unit_conversion.view",
        "POST": "inventory.unit_conversion.manage",
    }

    def get_queryset(self):
        return self.model.objects.select_related("from_unit", "to_unit").all()


class UnitConversionDetailView(CatalogueDetailView):
    model = UnitConversion
    serializer_class = UnitConversionSerializer
    permission_map = {
        "GET": "inventory.unit_conversion.view",
        "PATCH": "inventory.unit_conversion.manage",
    }

    def get_object(self, pk):
        return self.model.objects.select_related("from_unit", "to_unit").filter(pk=pk).first()


def _store_visible_to_user(store, user):
    if _has(user, "inventory.store.manage"):
        return True
    return StoreUserAccess.objects.filter(store=store, user=user, can_view=True).exists()


def _store_location_manage_allowed(store, user):
    if _has(user, "inventory.store.manage"):
        return True
    return (
        _has(user, "inventory.store_location.manage")
        and StoreUserAccess.objects.filter(
            store=store, user=user, can_manage_locations=True, can_view=True
        ).exists()
    )


class StoreListView(InventoryAPIView):
    permission_map = {"GET": "inventory.store.view", "POST": "inventory.store.manage"}

    def get(self, request):
        stores = Store.objects.all()
        if not _has(request.user, "inventory.store.manage"):
            allowed_ids = StoreUserAccess.objects.filter(
                user=request.user, can_view=True
            ).values_list("store_id", flat=True)
            stores = stores.filter(pk__in=allowed_ids)
        return paginate_queryset(request, stores, StoreSerializer)

    def post(self, request):
        serializer = StoreSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        saved = self.save_serializer(serializer)
        if isinstance(saved, Response):
            return saved
        return Response(StoreSerializer(saved).data, status=status.HTTP_201_CREATED)


class StoreDetailView(InventoryAPIView):
    permission_map = {"GET": "inventory.store.view", "PATCH": "inventory.store.manage"}

    def get(self, request, pk):
        store = Store.objects.filter(pk=pk).first()
        if store is None or not _store_visible_to_user(store, request.user):
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(StoreSerializer(store).data)

    def patch(self, request, pk):
        store = Store.objects.filter(pk=pk).first()
        if store is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        serializer = StoreSerializer(store, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        saved = self.save_serializer(serializer)
        if isinstance(saved, Response):
            return saved
        return Response(StoreSerializer(saved).data)


class StoreLocationsView(InventoryAPIView):
    permission_map = {
        "GET": "inventory.store_location.view",
        "POST": "inventory.store_location.manage",
    }

    def get(self, request, store_id):
        store = Store.objects.filter(pk=store_id).first()
        if store is None or not _store_visible_to_user(store, request.user):
            return Response(status=status.HTTP_404_NOT_FOUND)
        rows = StoreLocation.objects.filter(store=store)
        return Response(StoreLocationSerializer(rows, many=True).data)

    def post(self, request, store_id):
        store = Store.objects.filter(pk=store_id).first()
        if store is None or not _store_location_manage_allowed(store, request.user):
            return Response(status=status.HTTP_404_NOT_FOUND)
        serializer = StoreLocationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        saved = self.save_serializer(serializer, store=store)
        if isinstance(saved, Response):
            return saved
        return Response(StoreLocationSerializer(saved).data, status=status.HTTP_201_CREATED)


class StoreLocationDetailView(InventoryAPIView):
    permission_map = {"GET": "inventory.store_location.view", "PATCH": "inventory.store_location.manage"}

    def get(self, request, pk):
        location = StoreLocation.objects.select_related("store").filter(pk=pk).first()
        if location is None or not _store_visible_to_user(location.store, request.user):
            return Response(status=status.HTTP_404_NOT_FOUND)
        return Response(StoreLocationSerializer(location).data)

    def patch(self, request, pk):
        location = StoreLocation.objects.select_related("store").filter(pk=pk).first()
        if location is None or not _store_location_manage_allowed(location.store, request.user):
            return Response(status=status.HTTP_404_NOT_FOUND)
        serializer = StoreLocationSerializer(location, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        saved = self.save_serializer(serializer)
        if isinstance(saved, Response):
            return saved
        return Response(StoreLocationSerializer(saved).data)


class StoreAccessListView(InventoryAPIView):
    permission_map = {"GET": "inventory.store_access.view", "POST": "inventory.store_access.manage"}

    def get(self, request, store_id):
        store = Store.objects.filter(pk=store_id).first()
        if store is None or not _store_visible_to_user(store, request.user):
            return Response(status=status.HTTP_404_NOT_FOUND)
        rows = StoreUserAccess.objects.filter(store=store).select_related("user")
        return Response(StoreUserAccessSerializer(rows, many=True).data)

    def post(self, request, store_id):
        store = Store.objects.filter(pk=store_id).first()
        if store is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        serializer = StoreUserAccessSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        saved = self.save_serializer(serializer, store=store)
        if isinstance(saved, Response):
            return saved
        return Response(StoreUserAccessSerializer(saved).data, status=status.HTTP_201_CREATED)


class StoreAccessDetailView(InventoryAPIView):
    permission_map = {"PATCH": "inventory.store_access.manage", "DELETE": "inventory.store_access.manage"}

    def patch(self, request, pk):
        access = StoreUserAccess.objects.select_related("store", "user").filter(pk=pk).first()
        if access is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        serializer = StoreUserAccessSerializer(access, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        saved = self.save_serializer(serializer)
        if isinstance(saved, Response):
            return saved
        return Response(StoreUserAccessSerializer(saved).data)

    def delete(self, request, pk):
        access = StoreUserAccess.objects.filter(pk=pk).first()
        if access is None:
            return Response(status=status.HTTP_404_NOT_FOUND)
        access.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
