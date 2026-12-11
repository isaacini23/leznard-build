from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.core.models import TenantManager, TenantModel


class ImmutableAuditQuerySet(models.QuerySet):
    """Prevent bulk operations from bypassing AuditEvent model guards."""

    def update(self, **kwargs):
        raise ValidationError("Audit events are immutable.")

    def delete(self):
        raise ValidationError("Audit events cannot be deleted.")


class AuditEventManager(TenantManager.from_queryset(ImmutableAuditQuerySet)):
    pass


class AuditEventUnscopedManager(models.Manager.from_queryset(ImmutableAuditQuerySet)):
    pass


class AuditEvent(TenantModel):
    """Append-only record of a meaningful action inside one organization."""

    objects = AuditEventManager()
    unscoped = AuditEventUnscopedManager()

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True,
        on_delete=models.SET_NULL, related_name="organization_audit_events",
    )
    actor_email = models.EmailField(blank=True)
    action = models.CharField(max_length=100)
    object_type = models.CharField(max_length=100, blank=True)
    object_id = models.CharField(max_length=100, blank=True)
    description = models.CharField(max_length=500)
    metadata = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=500, blank=True)

    class Meta:
        ordering = ("-created_at", "-id")
        indexes = [
            models.Index(fields=["organization", "-created_at"], name="audit_org_created_idx"),
            models.Index(fields=["organization", "action", "-created_at"], name="audit_org_action_idx"),
            models.Index(fields=["organization", "actor", "-created_at"], name="audit_org_actor_idx"),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise ValidationError("Audit events are immutable.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Audit events cannot be deleted.")

    def __str__(self):
        return f"{self.action}: {self.description}"
