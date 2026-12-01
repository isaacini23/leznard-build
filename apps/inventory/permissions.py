from rest_framework.permissions import BasePermission

from apps.access.services import has_permission
from apps.core.tenancy import get_current_org_id


class InventoryPermission(BasePermission):
    message = "You do not have permission to perform this inventory action."

    def has_permission(self, request, view):
        code = view.permission_map.get(request.method)
        if not code:
            return False
        return has_permission(
            request.user,
            code,
            organization_id=get_current_org_id(),
        )
