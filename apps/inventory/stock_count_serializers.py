from rest_framework import serializers

from .models import StockCount, StockCountLine


class StockCountLineInputSerializer(serializers.Serializer):
    item = serializers.UUIDField()
    counted_quantity = serializers.DecimalField(max_digits=20, decimal_places=6, min_value=0)


class StockCountCreateSerializer(serializers.Serializer):
    store = serializers.UUIDField()
    reference = serializers.CharField(max_length=100)
    count_date = serializers.DateField()
    lines = StockCountLineInputSerializer(many=True, allow_empty=False)


class StockCountLineReadSerializer(serializers.ModelSerializer):
    item_sku = serializers.CharField(source="item.sku", read_only=True)
    variance = serializers.DecimalField(max_digits=21, decimal_places=6, read_only=True)

    class Meta:
        model = StockCountLine
        fields = ["id", "item", "item_sku", "system_quantity", "counted_quantity", "variance"]


class StockCountReadSerializer(serializers.ModelSerializer):
    lines = StockCountLineReadSerializer(many=True, read_only=True)

    class Meta:
        model = StockCount
        fields = ["id", "store", "reference", "count_date", "status", "created_by", "posted_by", "posted_at", "adjustment_movement", "lines", "created_at"]
