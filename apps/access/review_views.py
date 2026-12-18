from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.models import ClientJournalReview, ClientJournalReviewEvent
from apps.access.reviews import (
    _active_client_grant,
    _reviewer_can_access,
    decide_journal_review,
    request_journal_review,
)
from apps.access.services import get_permissions, has_permission
from apps.core.tenancy import get_current_org_id, organization_context
from apps.organizations.models import Organization


def _error(exc):
    if isinstance(exc, PermissionDenied):
        return Response({"detail": str(exc)}, status=403)
    details = getattr(exc, "message_dict", None) or getattr(exc, "messages", [str(exc)])
    return Response({"error": {"details": details}}, status=400)


def _payload(review):
    with organization_context(review.client_organization_id):
        from apps.accounting.models import JournalEntry
        journal = JournalEntry.objects.filter(pk=review.journal_entry_id).first()
        journal_payload = None if journal is None else {
            "id": str(journal.id),
            "reference": journal.reference,
            "description": journal.description,
            "entry_date": journal.entry_date,
            "status": journal.status,
        }
    events = [
        {
            "id": str(event.id),
            "event_type": event.event_type,
            "comment": event.comment,
            "actor": event.actor.email,
            "created_at": event.created_at,
        }
        for event in review.events.select_related("actor").all()
    ]
    return {
        "id": str(review.id),
        "client_organization_id": str(review.client_organization_id),
        "client_organization_name": review.client_organization.name,
        "journal_entry_id": str(review.journal_entry_id),
        "journal": journal_payload,
        "assigned_to_id": str(review.assigned_to_id),
        "assigned_to": review.assigned_to.email,
        "requested_by": review.requested_by.email,
        "status": review.status,
        "decision_comment": review.decision_comment,
        "decided_by": review.decided_by.email if review.decided_by else None,
        "decided_at": review.decided_at,
        "created_at": review.created_at,
        "events": events,
    }


class ClientJournalReviewListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        firm_id = get_current_org_id()
        if not firm_id:
            return Response({"detail": "Select your accounting firm first."}, status=400)
        manager = (
            has_permission(request.user, "accounting.practice.manage", firm_id)
            or has_permission(request.user, "access.role.manage", firm_id)
        )
        rows = ClientJournalReview.objects.select_related(
            "client_organization", "assigned_to", "requested_by", "decided_by"
        ).prefetch_related("events__actor")
        if not manager:
            rows = rows.filter(assigned_to=request.user)
        status_filter = request.query_params.get("status")
        if status_filter:
            rows = rows.filter(status=status_filter)
        visible = []
        for row in rows:
            # A review must not expose client journal details after the owner
            # revokes the firm's grant or the staff assignment is withdrawn.
            if _active_client_grant(firm_id, row.client_organization_id) is None:
                continue
            if not _reviewer_can_access(request.user, firm_id, row.client_organization_id):
                continue
            with organization_context(row.client_organization_id):
                client_permissions = get_permissions(request.user, row.client_organization_id)
            if "accounting.journal.view" not in client_permissions and "*" not in client_permissions:
                continue
            visible.append(_payload(row))
        return Response(visible)

    def post(self, request):
        try:
            review = request_journal_review(
                client_organization_id=request.data.get("client_organization_id"),
                journal_entry_id=request.data.get("journal_entry_id"),
                assigned_to_id=request.data.get("assigned_to_id"),
                requested_by=request.user,
            )
        except (PermissionDenied, DjangoValidationError) as exc:
            return _error(exc)
        review = ClientJournalReview.objects.select_related(
            "client_organization", "assigned_to", "requested_by", "decided_by"
        ).prefetch_related("events__actor").get(pk=review.pk)
        return Response(_payload(review), status=201)


class ClientJournalReviewDecisionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, review_id):
        try:
            review = decide_journal_review(
                review_id=review_id,
                actor=request.user,
                decision=request.data.get("decision"),
                comment=request.data.get("comment", ""),
            )
        except (PermissionDenied, DjangoValidationError) as exc:
            return _error(exc)
        except ClientJournalReview.DoesNotExist:
            return Response({"detail": "Review not found."}, status=404)
        review = ClientJournalReview.objects.select_related(
            "client_organization", "assigned_to", "requested_by", "decided_by"
        ).prefetch_related("events__actor").get(pk=review.pk)
        return Response(_payload(review))
