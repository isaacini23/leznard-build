from rest_framework import serializers

from .models import InventoryItem, StockMovement, StockMovementLine, StockReservation, Store, StoreLocation


class StockMovementLineInputSerializer(serializers.Serializer):
    item = serializers.UUIDField()
    quantity = serializers.DecimalField(max_digits=20, decimal_places=6, min_value=0.000001)
    from_store = serializers.UUIDField(required=False, allow_null=True)
    from_location = serializers.UUIDField(required=False, allow_null=True)
    to_store = serializers.UUIDField(required=False, allow_null=True)
    to_location = serializers.UUIDField(required=False, allow_null=True)
    adjustment_direction = serializers.ChoiceField(
        choices=StockMovementLine.AdjustmentDirection.choices, required=False, allow_blank=True
    )


class StockMovementCreateSerializer(serializers.Serializer):
    movement_type = serializers.ChoiceField(choices=StockMovement.MovementType.choices)
    movement_date = serializers.DateField()
    idempotency_key = serializers.CharField(max_length=100)
    reference = serializers.CharField(max_length=100, required=False, allow_blank=True)
    reason = serializers.CharField(max_length=300, required=False, allow_blank=True)
    notes = serializers.CharField(required=False, allow_blank=True)
    lines = StockMovementLineInputSerializer(many=True, allow_empty=False)


class StockReservationCreateSerializer(serializers.Serializer):
    item = serializers.UUIDField()
    store = serializers.UUIDField()
    quantity = serializers.DecimalField(max_digits=20, decimal_places=6, min_value=0.000001)
    reference = serializers.CharField(max_length=100)


class StockMovementLineReadSerializer(serializers.ModelSerializer):
    item_sku = serializers.CharField(source="item.sku", read_only=True)

    class Meta:
        model = StockMovementLine
        fields = ["id", "item", "item_sku", "quantity", "from_store", "from_location", "to_store", "to_location", "adjustment_direction"]


class StockMovementReadSerializer(serializers.ModelSerializer):
    lines = StockMovementLineReadSerializer(many=True, read_only=True)

    class Meta:
        model = StockMovement
        fields = ["id", "movement_type", "movement_date", "reference", "idempotency_key", "reason", "notes", "status", "created_by", "posted_by", "posted_at", "lines", "created_at"]


class StockReservationReadSerializer(serializers.ModelSerializer):
    item_sku = serializers.CharField(source="item.sku", read_only=True)
    store_code = serializers.CharField(source="store.code", read_only=True)

    class Meta:
        model = StockReservation
        fields = ["id", "item", "item_sku", "store", "store_code", "quantity", "reference", "status", "reserved_by", "released_at", "created_at"]
