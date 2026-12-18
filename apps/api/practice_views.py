from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.drf import require
from apps.access.models import AccountingPracticeAssignment, AccountingPracticeReview, AccountantAccessGrant, RoleAssignment
from apps.access.permissions import ALL, ACCOUNTANT_GRANTABLE_PERMISSIONS
from apps.access.services import get_permissions
from apps.audit.services import record_event
from apps.core.tenancy import get_current_org_id, organization_context
from apps.organizations.models import BusinessType, Membership, Organization
from apps.accounting.models import JournalEntry


class PracticeAssignmentSerializer(serializers.Serializer):
    client_organization_id = serializers.UUIDField()
    staff_user_id = serializers.UUIDField()
    permissions = serializers.ListField(
        child=serializers.ChoiceField(choices=ACCOUNTANT_GRANTABLE_PERMISSIONS),
        allow_empty=False,
    )

    def validate_permissions(self, value):
        return sorted(set(value))


def _assignment_payload(item):
    with organization_context(item.client_organization_id):
        client_grant = AccountantAccessGrant.objects.filter(
            accountant_organization_id=item.organization_id
        ).order_by("-created_at").first()
    return {
        "id": str(item.id),
        "client_organization_id": str(item.client_organization_id),
        "client_organization_name": item.client_organization.name,
        "client_organization_base_currency": item.client_organization.base_currency,
        "client_grant_status": client_grant.status if client_grant else "revoked",
        "staff_user_id": str(item.staff_id),
        "staff_email": item.staff.email,
        "staff_name": item.staff.full_name,
        "permissions": item.permissions,
        "status": item.status,
        "assigned_by": item.assigned_by.email,
        "created_at": item.created_at,
        "revoked_at": item.revoked_at,
    }


class AccountingPracticeAssignmentListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        firm_id = get_current_org_id()
        if not firm_id:
            return Response({"detail": "Select an accounting firm first."}, status=400)
        granted = get_permissions(request.user, firm_id)
        if ALL not in granted and not {
            "accounting_practice.assignment.view",
            "accounting_practice.assignment.manage",
        }.intersection(granted):
            return Response({"detail": "You cannot view practice assignments."}, status=403)
        rows = AccountingPracticeAssignment.objects.select_related(
            "client_organization", "staff", "assigned_by"
        ).order_by("client_organization__name", "staff__email")
        if ALL not in granted and "accounting_practice.assignment.manage" not in granted:
            rows = rows.filter(staff=request.user)
        return Response([_assignment_payload(item) for item in list(rows)])

    def post(self, request):
        firm_id = get_current_org_id()
        if not firm_id:
            return Response({"detail": "Select an accounting firm first."}, status=400)
        granted = get_permissions(request.user, firm_id)
        if ALL not in granted and "accounting_practice.assignment.manage" not in granted:
            return Response({"detail": "You cannot manage practice assignments."}, status=403)
        serializer = PracticeAssignmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        firm = Organization.objects.filter(pk=firm_id, business_type=BusinessType.ACCOUNTING_FIRM).first()
        if firm is None:
            return Response({"detail": "The selected organization is not an accounting firm."}, status=400)
        staff = Membership.objects.filter(
            organization_id=firm_id,
            user_id=values["staff_user_id"],
            status=Membership.Status.ACTIVE,
        ).select_related("user").first()
        if staff is None:
            raise serializers.ValidationError({"staff_user_id": "Choose an active member of this firm."})
        role = RoleAssignment.objects.filter(
            organization_id=firm_id, user_id=staff.user_id
        ).select_related("role").first()
        if role is None:
            raise serializers.ValidationError({"staff_user_id": "Assign a firm role before assigning clients."})
        with organization_context(values["client_organization_id"]):
            client_grant = AccountantAccessGrant.objects.filter(
                organization_id=values["client_organization_id"],
                accountant_organization_id=firm_id,
                status=AccountantAccessGrant.Status.ACTIVE,
            ).first()
        if client_grant is None:
            raise serializers.ValidationError({"client_organization_id": "This client has not granted active access to the firm."})
        requested = set(values["permissions"])
        if not requested.issubset(set(client_grant.permissions or [])):
            raise serializers.ValidationError({"permissions": "Permissions must be approved by the client owner."})
        role_permissions = set(role.role.permissions or [])
        if ALL not in role_permissions and not requested.issubset(role_permissions):
            raise serializers.ValidationError({"permissions": "Permissions exceed this staff member's firm role."})
        with transaction.atomic():
            item, _ = AccountingPracticeAssignment.objects.update_or_create(
                organization_id=firm_id,
                client_organization_id=values["client_organization_id"],
                staff=staff.user,
                defaults={
                    "permissions": sorted(requested),
                    "status": AccountingPracticeAssignment.Status.ACTIVE,
                    "assigned_by": request.user,
                    "revoked_by": None,
                    "revoked_at": None,
                },
            )
        record_event(
            actor=request.user,
            action="accounting_practice.assignment.created",
            description=f"Client access assigned to {staff.user.email}.",
            object_type="accounting_practice_assignment",
            object_id=item.id,
            metadata={"client_organization_id": str(item.client_organization_id), "staff_user_id": str(item.staff_id), "permissions": item.permissions},
            request=request,
        )
        return Response(_assignment_payload(item), status=status.HTTP_201_CREATED)


class AccountingPracticeAssignmentDetailView(APIView):
    permission_classes = [IsAuthenticated, require("accounting_practice.assignment.manage")]

    def patch(self, request, assignment_id):
        firm_id = get_current_org_id()
        with transaction.atomic():
            try:
                item = AccountingPracticeAssignment.objects.select_for_update().select_related(
                    "client_organization", "staff", "assigned_by"
                ).get(pk=assignment_id, organization_id=firm_id)
            except AccountingPracticeAssignment.DoesNotExist:
                return Response({"detail": "Assignment not found."}, status=404)
            allowed_fields = {"permissions", "status"}
            if not request.data or set(request.data.keys()) - allowed_fields:
                raise serializers.ValidationError("Only permissions and status can be updated.")
            if "permissions" in request.data:
                serializer = serializers.ListField(
                    child=serializers.ChoiceField(choices=ACCOUNTANT_GRANTABLE_PERMISSIONS),
                    allow_empty=False,
                )
                values = serializer.run_validation(request.data["permissions"])
                item.permissions = sorted(set(values))
            if "status" in request.data:
                if request.data["status"] not in AccountingPracticeAssignment.Status.values:
                    raise serializers.ValidationError({"status": "Choose active or revoked."})
                item.status = request.data["status"]
                if item.status == AccountingPracticeAssignment.Status.REVOKED:
                    item.revoked_by = request.user
                    item.revoked_at = timezone.now()
                else:
                    item.revoked_by = None
                    item.revoked_at = None
            try:
                item.save()
            except DjangoValidationError as exc:
                detail = getattr(exc, "message_dict", None) or getattr(exc, "messages", [str(exc)])
                raise serializers.ValidationError(detail)
            record_event(
                actor=request.user,
                action="accounting_practice.assignment.updated",
                description=f"Client access assignment for {item.staff.email} was updated.",
                object_type="accounting_practice_assignment",
                object_id=item.id,
                metadata={"status": item.status, "permissions": item.permissions},
                request=request,
            )
            return Response(_assignment_payload(item))



class AccountingPracticeReviewListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        firm_id = get_current_org_id()
        granted = get_permissions(request.user, firm_id)
        if ALL not in granted and not {
            "accounting_practice.review.view",
            "accounting_practice.review.manage",
            "accounting_practice.review.decide",
        }.intersection(granted):
            return Response({"detail": "You cannot view the practice review queue."}, status=403)
        rows = AccountingPracticeReview.objects.select_related(
            "client_organization", "assigned_to", "created_by", "reviewed_by"
        )
        if ALL not in granted and "accounting_practice.review.manage" not in granted:
            assigned_rows = list(rows.filter(assigned_to=request.user))
            visible_rows = []
            for item in assigned_rows:
                with organization_context(item.client_organization_id):
                    client_permissions = get_permissions(request.user, item.client_organization_id)
                if "accounting.journal.view" in client_permissions or ALL in client_permissions:
                    visible_rows.append(item)
            rows = visible_rows
        return Response([_review_payload(item) for item in rows])

    def post(self, request):
        firm_id = get_current_org_id()
        granted = get_permissions(request.user, firm_id)
        if ALL not in granted and "accounting_practice.review.manage" not in granted:
            return Response({"detail": "You cannot create review assignments."}, status=403)
        required = {"client_organization_id", "journal_id", "assigned_to_user_id"}
        if not isinstance(request.data, dict) or not required.issubset(request.data):
            raise serializers.ValidationError({"detail": "Provide client_organization_id, journal_id and assigned_to_user_id."})
        try:
            client_id = serializers.UUIDField().run_validation(request.data["client_organization_id"])
            journal_id = serializers.UUIDField().run_validation(request.data["journal_id"])
            reviewer_id = serializers.UUIDField().run_validation(request.data["assigned_to_user_id"])
        except serializers.ValidationError:
            raise
        reviewer = Membership.objects.filter(
            organization_id=firm_id,
            user_id=reviewer_id,
            status=Membership.Status.ACTIVE,
        ).select_related("user").first()
        if reviewer is None:
            raise serializers.ValidationError({"assigned_to_user_id": "Choose an active firm member."})
        reviewer_role = RoleAssignment.objects.filter(
            organization_id=firm_id, user_id=reviewer_id
        ).select_related("role").first()
        reviewer_permissions = set(reviewer_role.role.permissions or []) if reviewer_role else set()
        if ALL not in reviewer_permissions and "accounting_practice.review.decide" not in reviewer_permissions:
            raise serializers.ValidationError({"assigned_to_user_id": "The selected staff member does not have review permission."})
        with organization_context(client_id):
            actor_client_permissions = get_permissions(request.user, client_id)
            reviewer_effective_permissions = get_permissions(reviewer.user, client_id)
            journal = (
                JournalEntry.objects.filter(
                    pk=journal_id, status=JournalEntry.Status.DRAFT
                ).first()
                if "accounting.journal.view" in actor_client_permissions or ALL in actor_client_permissions
                else None
            )
        if "accounting.journal.view" not in actor_client_permissions and ALL not in actor_client_permissions:
            raise serializers.ValidationError({"client_organization_id": "The manager needs active client journal-view permission to create a review."})
        if "accounting.journal.view" not in reviewer_effective_permissions and ALL not in reviewer_effective_permissions:
            raise serializers.ValidationError({"assigned_to_user_id": "The reviewer needs an active client assignment with journal-view permission."})
        if journal is None:
            raise serializers.ValidationError({"journal_id": "Choose an existing draft journal in the selected client company."})
        from django.db import IntegrityError
        try:
            with transaction.atomic():
                item = AccountingPracticeReview.objects.create(
                    organization_id=firm_id,
                    client_organization_id=client_id,
                    journal_id=journal.pk,
                    journal_reference=journal.reference,
                    journal_date=journal.entry_date,
                    journal_description=journal.description,
                    assigned_to=reviewer.user,
                    created_by=request.user,
                )
        except IntegrityError:
            raise serializers.ValidationError({"journal_id": "This journal already has a review record."})
        record_event(
            actor=request.user,
            action="accounting_practice.review.created",
            description=f"Journal review assigned to {reviewer.user.email}.",
            object_type="accounting_practice_review",
            object_id=item.id,
            metadata={"client_organization_id": str(client_id), "journal_id": str(journal_id), "assigned_to": str(reviewer_id)},
            request=request,
        )
        return Response(_review_payload(item), status=status.HTTP_201_CREATED)


def _review_payload(item):
    return {
        "id": str(item.id),
        "client_organization_id": str(item.client_organization_id),
        "client_organization_name": item.client_organization.name,
        "journal_id": str(item.journal_id),
        "journal_reference": item.journal_reference,
        "journal_date": item.journal_date,
        "journal_description": item.journal_description,
        "assigned_to_user_id": str(item.assigned_to_id),
        "assigned_to_name": item.assigned_to.full_name or item.assigned_to.email,
        "assigned_to_email": item.assigned_to.email,
        "status": item.status,
        "review_notes": item.review_notes,
        "created_by": item.created_by.email,
        "reviewed_by": item.reviewed_by.email if item.reviewed_by else None,
        "reviewed_at": item.reviewed_at,
        "created_at": item.created_at,
    }


class AccountingPracticeReviewDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, review_id):
        firm_id = get_current_org_id()
        granted = get_permissions(request.user, firm_id)
        can_manage = ALL in granted or "accounting_practice.review.manage" in granted
        can_decide = ALL in granted or "accounting_practice.review.decide" in granted
        if not can_manage and not can_decide:
            return Response({"detail": "You cannot update review items."}, status=403)
        if not request.data or set(request.data.keys()) - {"status", "review_notes"}:
            raise serializers.ValidationError("Only status and review_notes can be updated.")
        with transaction.atomic():
            try:
                item = AccountingPracticeReview.objects.select_for_update().select_related(
                    "client_organization", "assigned_to", "created_by"
                ).get(pk=review_id, organization_id=firm_id)
            except AccountingPracticeReview.DoesNotExist:
                return Response({"detail": "Review item not found."}, status=404)
            if not can_manage and item.assigned_to_id != request.user.id:
                return Response({"detail": "You can only update review items assigned to you."}, status=403)
            with organization_context(item.client_organization_id):
                client_permissions = get_permissions(request.user, item.client_organization_id)
                current_journal = JournalEntry.objects.filter(pk=item.journal_id).first()
            if "accounting.journal.view" not in client_permissions and ALL not in client_permissions:
                return Response({"detail": "The client grant or staff assignment no longer allows journal review."}, status=403)
            if request.data.get("status") == AccountingPracticeReview.Status.APPROVED:
                if current_journal is None or current_journal.status != JournalEntry.Status.DRAFT:
                    raise serializers.ValidationError({"status": "Only a journal that is still in draft can receive review approval."})
            if "review_notes" in request.data:
                notes = request.data["review_notes"]
                if not isinstance(notes, str) or len(notes) > 4000:
                    raise serializers.ValidationError({"review_notes": "Use text up to 4,000 characters."})
                item.review_notes = notes
            if "status" in request.data:
                new_status = request.data["status"]
                if new_status not in AccountingPracticeReview.Status.values:
                    raise serializers.ValidationError({"status": "Choose pending, in_review, approved or rejected."})
                current = item.status
                valid = (
                    (current == AccountingPracticeReview.Status.PENDING and new_status == AccountingPracticeReview.Status.IN_REVIEW)
                    or (current == AccountingPracticeReview.Status.REJECTED and new_status == AccountingPracticeReview.Status.IN_REVIEW)
                    or (current == AccountingPracticeReview.Status.IN_REVIEW and new_status in {
                        AccountingPracticeReview.Status.APPROVED,
                        AccountingPracticeReview.Status.REJECTED,
                    })
                )
                if new_status != current and not valid:
                    raise serializers.ValidationError({"status": f"Cannot move a review from {current} to {new_status}."})
                item.status = new_status
                if new_status in {AccountingPracticeReview.Status.APPROVED, AccountingPracticeReview.Status.REJECTED}:
                    item.reviewed_by = request.user
                    item.reviewed_at = timezone.now()
                elif new_status == AccountingPracticeReview.Status.IN_REVIEW:
                    item.reviewed_by = None
                    item.reviewed_at = None
            item.save()
            record_event(
                actor=request.user,
                action="accounting_practice.review.updated",
                description=f"Journal review {item.journal_reference or item.journal_id} was updated.",
                object_type="accounting_practice_review",
                object_id=item.id,
                metadata={"status": item.status, "review_notes": item.review_notes},
                request=request,
            )
            return Response(_review_payload(item))
