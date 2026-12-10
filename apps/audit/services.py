from apps.core.tenancy import get_current_org_id

from .models import AuditEvent


def record_event(*, actor=None, action, description, object_type="", object_id="", metadata=None, request=None):
    """Persist an event in the currently selected organization."""
    if get_current_org_id() is None:
        return None
    ip_address = None
    user_agent = ""
    if request is not None:
        forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
        ip_address = forwarded.split(",", 1)[0].strip() if forwarded else request.META.get("REMOTE_ADDR")
        user_agent = request.META.get("HTTP_USER_AGENT", "")[:500]
    return AuditEvent.objects.create(
        actor=actor,
        actor_email=getattr(actor, "email", "") or "",
        action=action,
        description=description[:500],
        object_type=object_type[:100],
        object_id=str(object_id or "")[:100],
        metadata=metadata or {},
        ip_address=ip_address,
        user_agent=user_agent,
    )
