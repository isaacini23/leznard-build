import uuid

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.access.models import (
    AccountantAccessGrant,
    ClientJournalReview,
    ClientJournalReviewEvent,
    ClientStaffAssignment,
    RoleAssignment,
)
from apps.access.permissions import ALL
from apps.access.services import _has_active_membership, get_permissions, has_permission
from apps.accounting.models import JournalEntry
from apps.core.tenancy import get_current_org_id, organization_context
from apps.organizations.models import BusinessType, Membership, Organization


def _active_client_grant(firm_id, client_id):
    with organization_context(client_id):
        return AccountantAccessGrant.objects.filter(
            accountant_organization_id=firm_id,
            status=AccountantAccessGrant.Status.ACTIVE,
        ).first()


def _reviewer_can_access(reviewer, firm_id, client_id):
    if not _has_active_membership(reviewer, firm_id):
        return False
    with organization_context(firm_id):
        role = (
            RoleAssignment.objects.filter(
                organization_id=firm_id,
                user=reviewer,
                role__organization_id=firm_id,
            )
            .select_related("role")
            .first()
        )
        if role is None:
            return False
        firm_permissions = set(role.role.permissions or [])
        if ALL in firm_permissions or "access.role.manage" in firm_permissions or "accounting.practice.manage" in firm_permissions:
            return True
        return ClientStaffAssignment.objects.filter(
            organization_id=firm_id,
            client_organization_id=client_id,
            staff_user=reviewer,
            status=ClientStaffAssignment.Status.ACTIVE,
            permissions__contains=["accounting.journal.view"],
        ).exists()


def request_journal_review(*, client_organization_id, journal_entry_id, assigned_to_id, requested_by):
    firm_id = get_current_org_id()
    if firm_id is None or not _has_active_membership(requested_by, firm_id):
        raise PermissionDenied("Select the firm and use an active firm membership.")
    if not Organization.objects.filter(pk=firm_id, business_type=BusinessType.ACCOUNTING_FIRM).exists():
        raise PermissionDenied("Journal review workflows are available only to registered accounting firms.")
    if not (
        has_permission(requested_by, "accounting.practice.manage", firm_id)
        or has_permission(requested_by, "access.role.manage", firm_id)
    ):
        raise PermissionDenied("Only a practice manager can create review assignments.")

    try:
        client_id = uuid.UUID(str(client_organization_id))
        journal_id = uuid.UUID(str(journal_entry_id))
        reviewer_id = uuid.UUID(str(assigned_to_id))
    except (TypeError, ValueError):
        raise ValidationError("Choose a valid client, journal and reviewer.")

    grant = _active_client_grant(firm_id, client_id)
    if grant is None:
        raise ValidationError({"client_organization_id": "The client has no active grant for this firm."})
    reviewer_membership = Membership.objects.filter(
        organization_id=firm_id,
        user_id=reviewer_id,
        status=Membership.Status.ACTIVE,
    ).select_related("user").first()
    if reviewer_membership is None:
        raise ValidationError({"assigned_to_id": "Choose an active member of this firm."})
    reviewer = reviewer_membership.user
    if not _reviewer_can_access(reviewer, firm_id, client_id):
        raise ValidationError({"assigned_to_id": "The reviewer must have journal-view access to this client."})

    with organization_context(client_id):
        if "accounting.journal.view" not in get_permissions(
            reviewer,
            client_id,
        ):
            raise PermissionDenied("The reviewer does not have effective journal-view permission for this client.")
        journal = JournalEntry.objects.filter(pk=journal_id).first()
        if journal is None:
            raise ValidationError({"journal_entry_id": "Journal entry not found in this client organization."})
        if journal.status != JournalEntry.Status.DRAFT:
            raise ValidationError({"journal_entry_id": "Only draft journals can be submitted for review."})

    try:
        with transaction.atomic(), organization_context(firm_id):
            review, created = ClientJournalReview.objects.get_or_create(
                organization_id=firm_id,
                client_organization_id=client_id,
                journal_entry_id=journal_id,
                defaults={
                    "assigned_to_id": reviewer_id,
                    "requested_by": requested_by,
                    "status": ClientJournalReview.Status.PENDING,
                },
            )
            reassignment_comment = ""
            if not created:
                if review.status == ClientJournalReview.Status.PENDING:
                    if _reviewer_can_access(review.assigned_to, firm_id, client_id):
                        raise ValidationError({"journal_entry_id": "This journal already has a pending review assigned to an active reviewer."})
                    reassignment_comment = (
                        f"Reassigned from {review.assigned_to.email} because the previous reviewer "
                        "no longer has active access to this client."
                    )
                review.assigned_to_id = reviewer_id
                review.requested_by = requested_by
                review.status = ClientJournalReview.Status.PENDING
                review.decision_comment = ""
                review.decided_by = None
                review.decided_at = None
                review.save()
            ClientJournalReviewEvent.objects.create(
                review=review,
                event_type=ClientJournalReviewEvent.EventType.REQUESTED,
                actor=requested_by,
                comment=reassignment_comment,
            )
            return review
    except IntegrityError:
        raise ValidationError({"journal_entry_id": "A review already exists for this client journal."})


def decide_journal_review(*, review_id, actor, decision, comment=""):
    firm_id = get_current_org_id()
    if firm_id is None or not _has_active_membership(actor, firm_id):
        raise PermissionDenied("Select the firm and use an active firm membership.")
    if decision not in (ClientJournalReview.Status.APPROVED, ClientJournalReview.Status.REJECTED):
        raise ValidationError({"decision": "Choose approved or rejected."})
    if decision == ClientJournalReview.Status.REJECTED and not str(comment).strip():
        raise ValidationError({"comment": "A reason is required when rejecting a journal."})

    with transaction.atomic(), organization_context(firm_id):
        try:
            review = ClientJournalReview.objects.select_for_update().select_related(
                "assigned_to", "client_organization"
            ).get(pk=review_id)
        except ClientJournalReview.DoesNotExist:
            raise
        is_manager = (
            has_permission(actor, "accounting.practice.manage", firm_id)
            or has_permission(actor, "access.role.manage", firm_id)
        )
        if review.assigned_to_id != actor.id and not is_manager:
            raise PermissionDenied("Only the assigned reviewer or a practice manager can decide this review.")
        if review.status != ClientJournalReview.Status.PENDING:
            raise ValidationError({"review": "Only pending reviews can be decided."})
        grant = _active_client_grant(firm_id, review.client_organization_id)
        if grant is None:
            raise PermissionDenied("The client's accountant access grant is no longer active.")
        with organization_context(review.client_organization_id):
            permissions = get_permissions(actor, review.client_organization_id)
            if "accounting.journal.view" not in permissions and "*" not in permissions:
                raise PermissionDenied("You no longer have journal-view access to this client.")
            journal = JournalEntry.objects.filter(pk=review.journal_entry_id).first()
            if journal is None or journal.status != JournalEntry.Status.DRAFT:
                raise ValidationError({"journal": "The journal is no longer available as a draft for review."})

        review.status = decision
        review.decision_comment = str(comment).strip()
        review.decided_by = actor
        review.decided_at = timezone.now()
        review.save(update_fields=[
            "status", "decision_comment", "decided_by", "decided_at", "updated_at"
        ])
        ClientJournalReviewEvent.objects.create(
            review=review,
            event_type=(
                ClientJournalReviewEvent.EventType.APPROVED
                if decision == ClientJournalReview.Status.APPROVED
                else ClientJournalReviewEvent.EventType.REJECTED
            ),
            actor=actor,
            comment=review.decision_comment,
        )
        return review
