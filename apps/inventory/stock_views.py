from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.services import has_permission
from apps.core.tenancy import get_current_org_id
from apps.api.pagination import paginate_queryset, paginate_data
from apps.organizations.models import Organization

from .models import InventoryItem, StockCount, StockLedgerEntry, StockMovement, StockReservation, Store, StoreUserAccess
from .permissions import InventoryPermission
from .stock_serializers import (
    StockMovementCreateSerializer, StockMovementReadSerializer,
    StockReservationCreateSerializer, StockReservationReadSerializer,
)
from .stock_count_serializers import StockCountCreateSerializer, StockCountReadSerializer
from .stock_services import (
    available_quantity, change_reservation_status, create_stock_count,
    create_stock_movement, post_stock_count, post_stock_movement,
    reserve_stock, stock_balance,
)


def _can_store(user, store):
    if has_permission(user, "inventory.store.manage", organization_id=get_current_org_id()):
        return True
    return StoreUserAccess.objects.filter(store=store, user=user, can_view=True).exists()


def _failure(exc):
    if isinstance(exc, DjangoValidationError):
        detail = exc.message_dict if hasattr(exc, "message_dict") else exc.messages
        return Response({"error": {"details": detail}}, status=status.HTTP_400_BAD_REQUEST)
    if isinstance(exc, IntegrityError):
        return Response({"error": {"message": "The request conflicts with an existing stock record or idempotency key."}}, status=status.HTTP_409_CONFLICT)
    raise exc


class StockMovementListCreateView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {"GET": "inventory.stock.view", "POST": "inventory.stock.movement.manage"}

    def get(self, request):
        rows = StockMovement.objects.prefetch_related("lines", "lines__item", "lines__from_store", "lines__to_store")
        visible = [
            movement for movement in rows
            if all(_can_store(request.user, store)
                   for line in movement.lines.all()
                   for store in (line.from_store, line.to_store) if store)
        ]
        return paginate_queryset(request, visible, StockMovementReadSerializer)

    def post(self, request):
        serializer = StockMovementCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        org_id = get_current_org_id()
        try:
            org = Organization.objects.get(pk=org_id)
            lines = []
            for row in data.pop("lines"):
                item = InventoryItem.objects.filter(pk=row.pop("item"), is_active=True).first()
                if item is None:
                    return Response({"error": {"message": "An active inventory item was not found."}}, status=400)
                for field in ("from_store", "to_store"):
                    if row.get(field):
                        store = Store.objects.filter(pk=row[field], is_active=True).first()
                        if store is None or not _can_store(request.user, store):
                            return Response({"error": {"message": "A selected store is unavailable."}}, status=404)
                        row[field] = store
                for field in ("from_location", "to_location"):
                    if row.get(field):
                        from .models import StoreLocation
                        location = StoreLocation.objects.filter(pk=row[field], is_active=True).first()
                        if location is None:
                            return Response({"error": {"message": "A selected store location is unavailable."}}, status=404)
                        row[field] = location
                lines.append({"item": item, **row})
            movement = create_stock_movement(
                org, created_by=request.user, lines=lines, **data
            )
            return Response(StockMovementReadSerializer(movement).data, status=201)
        except (DjangoValidationError, IntegrityError) as exc:
            return _failure(exc)


class StockMovementDetailView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {"GET": "inventory.stock.view"}

    def get(self, request, pk):
        movement = StockMovement.objects.prefetch_related("lines", "lines__item").filter(pk=pk).first()
        if movement is None or not all(
            _can_store(request.user, store)
            for line in movement.lines.all()
            for store in (line.from_store, line.to_store) if store
        ):
            return Response(status=404)
        return Response(StockMovementReadSerializer(movement).data)


class StockMovementPostView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {"POST": "inventory.stock.movement.manage"}

    def post(self, request, pk):
        movement = StockMovement.objects.filter(pk=pk).first()
        if movement is None:
            return Response(status=404)
        if not all(_can_store(request.user, store) for line in movement.lines.all() for store in (line.from_store, line.to_store) if store):
            return Response(status=404)
        try:
            posted = post_stock_movement(movement, posted_by=request.user)
            return Response(StockMovementReadSerializer(posted).data)
        except (DjangoValidationError, IntegrityError) as exc:
            return _failure(exc)


class StockBalanceView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {"GET": "inventory.stock.view"}

    def get(self, request):
        rows = []
        item_id = request.query_params.get("item")
        store_id = request.query_params.get("store")
        stores = Store.objects.all()
        if store_id:
            stores = stores.filter(pk=store_id)
        stores = [store for store in stores if _can_store(request.user, store)]
        items = InventoryItem.objects.filter(is_active=True)
        if item_id:
            items = items.filter(pk=item_id)
        for store in stores:
            for item in items:
                on_hand = stock_balance(item, store)
                reserved = sum(
                    (r.quantity for r in StockReservation.objects.filter(
                        item=item, store=store, status=StockReservation.Status.ACTIVE
                    )), Decimal("0")
                )
                rows.append({
                    "item": str(item.pk), "sku": item.sku, "store": str(store.pk),
                    "store_code": store.code, "on_hand": str(on_hand),
                    "reserved": str(reserved), "available": str(on_hand - reserved),
                })
        return Response(rows)


class StockLedgerView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {"GET": "inventory.stock.view"}

    def get(self, request):
        rows = StockLedgerEntry.objects.select_related("item", "store", "movement_line__movement")
        item_id = request.query_params.get("item")
        store_id = request.query_params.get("store")
        if item_id:
            rows = rows.filter(item_id=item_id)
        if store_id:
            rows = rows.filter(store_id=store_id)
        rows = [row for row in rows if _can_store(request.user, row.store)]
        return paginate_data(request, rows, lambda row: {
            "id": str(row.pk), "item": str(row.item_id), "sku": row.item.sku,
            "store": str(row.store_id), "store_code": row.store.code,
            "movement": str(row.movement_line.movement_id),
            "movement_type": row.movement_line.movement.movement_type,
            "movement_date": row.movement_line.movement.movement_date,
            "quantity_delta": str(row.quantity_delta), "created_at": row.created_at,
        })


class StockReservationListCreateView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {"GET": "inventory.stock.view", "POST": "inventory.stock.reservation.manage"}

    def get(self, request):
        rows = StockReservation.objects.select_related("item", "store")
        visible = [row for row in rows if _can_store(request.user, row.store)]
        return paginate_queryset(request, visible, StockReservationReadSerializer)

    def post(self, request):
        serializer = StockReservationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        item = InventoryItem.objects.filter(pk=data["item"], is_active=True).first()
        store = Store.objects.filter(pk=data["store"], is_active=True).first()
        if item is None or store is None or not _can_store(request.user, store):
            return Response(status=404)
        try:
            org = Organization.objects.get(pk=get_current_org_id())
            reservation = reserve_stock(org, item=item, store=store, quantity=data["quantity"],
                                        reference=data["reference"], reserved_by=request.user)
            return Response(StockReservationReadSerializer(reservation).data, status=201)
        except (DjangoValidationError, IntegrityError) as exc:
            return _failure(exc)


class StockReservationReleaseView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {"POST": "inventory.stock.reservation.manage"}

    def post(self, request, pk):
        reservation = StockReservation.objects.select_related("store").filter(pk=pk).first()
        if reservation is None or not _can_store(request.user, reservation.store):
            return Response(status=404)
        try:
            updated = change_reservation_status(reservation, status=StockReservation.Status.RELEASED)
            return Response(StockReservationReadSerializer(updated).data)
        except DjangoValidationError as exc:
            return _failure(exc)



class StockCountListCreateView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {"GET": "inventory.stock.view", "POST": "inventory.stock.movement.manage"}

    def get(self, request):
        rows = StockCount.objects.select_related("store").prefetch_related("lines", "lines__item")
        visible = [row for row in rows if _can_store(request.user, row.store)]
        return paginate_queryset(request, visible, StockCountReadSerializer)

    def post(self, request):
        serializer = StockCountCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        store = Store.objects.filter(pk=data["store"], is_active=True).first()
        if store is None or not _can_store(request.user, store):
            return Response(status=404)
        try:
            org = Organization.objects.get(pk=get_current_org_id())
            count = create_stock_count(
                org, store=store, count_date=data["count_date"],
                reference=data["reference"], created_by=request.user,
                lines=data["lines"],
            )
            return Response(StockCountReadSerializer(count).data, status=201)
        except (DjangoValidationError, IntegrityError) as exc:
            return _failure(exc)


class StockCountPostView(APIView):
    permission_classes = [IsAuthenticated, InventoryPermission]
    permission_map = {"POST": "inventory.stock.movement.manage"}

    def post(self, request, pk):
        count = StockCount.objects.select_related("store").filter(pk=pk).first()
        if count is None or not _can_store(request.user, count.store):
            return Response(status=404)
        try:
            posted = post_stock_count(count, posted_by=request.user)
            return Response(StockCountReadSerializer(posted).data)
        except (DjangoValidationError, IntegrityError) as exc:
            return _failure(exc)
