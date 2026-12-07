from django.contrib import admin

from .models import BusinessTypeChange, Membership, Organization


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "business_type", "country", "base_currency", "created_at")
    readonly_fields = ("business_type", "business_type_registered_at")
    search_fields = ("name", "legal_name")


@admin.register(Membership)
class MembershipAdmin(admin.ModelAdmin):
    list_display = ("user", "organization", "status", "created_at")
    list_filter = ("status",)


@admin.register(BusinessTypeChange)
class BusinessTypeChangeAdmin(admin.ModelAdmin):
    list_display = (
        "organization", "previous_business_type", "new_business_type",
        "source", "changed_by", "created_at",
    )
    list_filter = ("source", "previous_business_type", "new_business_type")
    search_fields = ("organization__name", "changed_by__email", "reason")
    readonly_fields = (
        "organization", "previous_business_type", "new_business_type",
        "changed_by", "source", "reason", "created_at", "updated_at",
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
