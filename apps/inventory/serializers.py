import copy

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.core.tenancy import get_current_org_id

from .models import (
    InventoryItem, MaterialCategory, Store, StoreLocation, StoreUserAccess,
    UnitConversion, UnitOfMeasure,
)


class TenantModelSerializer(serializers.ModelSerializer):
    """Run model relationship validation during API validation, not only save."""

    def validate(self, attrs):
        candidate = copy.copy(self.instance) if self.instance is not None else self.Meta.model()
        for field, value in attrs.items():
            setattr(candidate, field, value)
        candidate.organization_id = get_current_org_id()
        try:
            candidate.clean()
        except DjangoValidationError as exc:
            if hasattr(exc, "message_dict"):
                raise serializers.ValidationError(exc.message_dict) from exc
            raise serializers.ValidationError(exc.messages) from exc
        return attrs


class MaterialCategorySerializer(TenantModelSerializer):
    class Meta:
        model = MaterialCategory
        fields = ["id", "name", "code", "description", "parent", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class UnitOfMeasureSerializer(TenantModelSerializer):
    class Meta:
        model = UnitOfMeasure
        fields = ["id", "code", "name", "dimension", "precision", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class UnitConversionSerializer(TenantModelSerializer):
    from_unit_code = serializers.CharField(source="from_unit.code", read_only=True)
    to_unit_code = serializers.CharField(source="to_unit.code", read_only=True)

    class Meta:
        model = UnitConversion
        fields = ["id", "from_unit", "from_unit_code", "to_unit", "to_unit_code", "factor", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class InventoryItemSerializer(TenantModelSerializer):
    category_name = serializers.CharField(source="category.name", read_only=True)
    base_unit_code = serializers.CharField(source="base_unit.code", read_only=True)

    class Meta:
        model = InventoryItem
        fields = [
            "id", "sku", "name", "description", "category", "category_name",
            "base_unit", "base_unit_code", "track_lot", "is_active",
            "created_at", "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class StoreSerializer(TenantModelSerializer):
    class Meta:
        model = Store
        fields = ["id", "code", "name", "store_type", "description", "address", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class StoreLocationSerializer(TenantModelSerializer):
    store = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = StoreLocation
        fields = ["id", "store", "code", "name", "description", "is_active", "created_at", "updated_at"]
        read_only_fields = ["id", "store", "created_at", "updated_at"]


class StoreUserAccessSerializer(TenantModelSerializer):
    store = serializers.PrimaryKeyRelatedField(read_only=True)
    user_email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = StoreUserAccess
        fields = ["id", "store", "user", "user_email", "can_view", "can_manage_locations", "created_at", "updated_at"]
        read_only_fields = ["id", "store", "user_email", "created_at", "updated_at"]
