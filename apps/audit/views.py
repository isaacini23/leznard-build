from datetime import date
import uuid

from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.drf import require
from apps.core.tenancy import get_current_org_id

from .models import AuditEvent


class AuditEventListView(APIView):
    permission_classes = [IsAuthenticated, require("audit.log.view")]

    def get(self, request):
        if get_current_org_id() is None:
            return Response({"detail": "Select an organization first."}, status=400)

        events = AuditEvent.objects.order_by("-created_at", "-id")
        params = request.query_params
        if params.get("action"):
            events = events.filter(action=params["action"])
        if params.get("object_type"):
            events = events.filter(object_type=params["object_type"])
        if params.get("actor"):
            try:
                actor_id = uuid.UUID(params["actor"])
            except (TypeError, ValueError):
                return Response({"actor": ["Use a valid user UUID."]}, status=400)
            events = events.filter(actor_id=actor_id)

        for key, lookup in (("date_from", "created_at__date__gte"), ("date_to", "created_at__date__lte")):
            value = params.get(key)
            if value:
                try:
                    date.fromisoformat(value)
                except ValueError:
                    return Response({key: ["Use YYYY-MM-DD."]}, status=400)
                events = events.filter(**{lookup: value})

        try:
            page = max(int(params.get("page", "1")), 1)
            page_size = min(max(int(params.get("page_size", "25")), 1), 100)
        except (TypeError, ValueError):
            return Response({"detail": "page and page_size must be integers."}, status=400)

        count = events.count()
        start = (page - 1) * page_size
        return Response({
            "count": count,
            "page": page,
            "page_size": page_size,
            "results": [{
                "id": str(item.id),
                "timestamp": item.created_at,
                "actor_id": str(item.actor_id) if item.actor_id else None,
                "actor_email": item.actor_email,
                "action": item.action,
                "object_type": item.object_type,
                "object_id": item.object_id,
                "description": item.description,
                "metadata": item.metadata,
                "ip_address": item.ip_address,
            } for item in events[start:start + page_size]],
        })
