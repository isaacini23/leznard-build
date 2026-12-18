from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.drf import require
from apps.access.models import AccountingPracticeAssignment, AccountantAccessGrant, RoleAssignment
from apps.access.permissions import ALL, ACCOUNTANT_GRANTABLE_PERMISSIONS
from apps.access.services import get_permissions
from apps.audit.services import record_event
from apps.core.tenancy import get_current_org_id, organization_context
from apps.organizations.models import BusinessType, Membership, Organization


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
    return {
        "id": str(item.id),
        "client_organization_id": str(item.client_organization_id),
        "client_organization_name": item.client_organization.name,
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
        return Response([_assignment_payload(item) for item in rows])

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
                    from django.utils import timezone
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
