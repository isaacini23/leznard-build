from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.models import AccountantAccessGrant, ClientStaffAssignment, Invitation
from apps.audit.services import record_event
from apps.access.services import (
    _has_active_membership,
    assign_client_staff,
    get_permissions,
    has_permission,
    revoke_client_staff_assignment,
)
from apps.core.tenancy import get_current_org_id
from apps.core.tenancy import organization_context
from apps.organizations.models import BusinessType, Organization


def _error(exc):
    if isinstance(exc, PermissionDenied):
        return Response({"detail": str(exc)}, status=403)
    details = getattr(exc, "message_dict", None) or getattr(exc, "messages", [str(exc)])
    return Response({"error": {"details": details}}, status=400)


def _payload(row):
    return {
        "id": str(row.id),
        "client_organization_id": str(row.client_organization_id),
        "client_organization_name": row.client_organization.name,
        "staff_user_id": str(row.staff_user_id),
        "staff_email": row.staff_user.email,
        "staff_name": row.staff_user.full_name,
        "permissions": row.permissions,
        "status": row.status,
        "assigned_by": row.assigned_by.email,
        "created_at": row.created_at,
        "revoked_at": row.revoked_at,
    }


class ClientStaffAssignmentListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        firm_id = get_current_org_id()
        if not (
            has_permission(request.user, "accounting.practice.manage", firm_id)
            or has_permission(request.user, "access.role.manage", firm_id)
        ):
            return Response({"detail": "Permission denied."}, status=403)
        rows = ClientStaffAssignment.objects.select_related(
            "client_organization", "staff_user", "assigned_by"
        ).order_by("client_organization__name", "staff_user__email")
        client_id = request.query_params.get("client_organization_id")
        staff_id = request.query_params.get("staff_user_id")
        if client_id:
            rows = rows.filter(client_organization_id=client_id)
        if staff_id:
            rows = rows.filter(staff_user_id=staff_id)
        return Response([_payload(row) for row in rows])

    def post(self, request):
        try:
            row = assign_client_staff(
                client_organization_id=request.data.get("client_organization_id"),
                staff_user_id=request.data.get("staff_user_id"),
                permissions=request.data.get("permissions", []),
                assigned_by=request.user,
            )
        except (PermissionDenied, DjangoValidationError) as exc:
            return _error(exc)
        row = ClientStaffAssignment.objects.select_related(
            "client_organization", "staff_user", "assigned_by"
        ).get(pk=row.pk)
        record_event(
            actor=request.user,
            action="accounting_practice.client_staff.assigned",
            description=f"{row.staff_user.email} was assigned to {row.client_organization.name}.",
            object_type="client_staff_assignment",
            object_id=row.id,
            metadata={
                "client_organization_id": str(row.client_organization_id),
                "staff_user_id": str(row.staff_user_id),
                "permissions": row.permissions,
            },
            request=request,
        )
        return Response(_payload(row), status=201)


class ClientStaffAssignmentRevokeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, assignment_id):
        try:
            row = revoke_client_staff_assignment(
                assignment_id=assignment_id,
                revoked_by=request.user,
            )
        except (PermissionDenied, DjangoValidationError) as exc:
            return _error(exc)
        except ClientStaffAssignment.DoesNotExist:
            return Response({"detail": "Assignment not found."}, status=404)
        row = ClientStaffAssignment.objects.select_related(
            "client_organization", "staff_user", "assigned_by"
        ).get(pk=row.pk)
        record_event(
            actor=request.user,
            action="accounting_practice.client_staff.assignment_revoked",
            description=f"{row.staff_user.email}'s assignment to {row.client_organization.name} was revoked.",
            object_type="client_staff_assignment",
            object_id=row.id,
            metadata={
                "client_organization_id": str(row.client_organization_id),
                "staff_user_id": str(row.staff_user_id),
            },
            request=request,
        )
        return Response(_payload(row))


class AccountingPracticeClientListView(APIView):
    """List all accepted clients for managers and only assigned clients for staff."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        firm_id = get_current_org_id()
        if not firm_id or not _has_active_membership(request.user, firm_id):
            return Response({"detail": "An active accounting-firm membership is required."}, status=403)
        if not Organization.objects.filter(
            pk=firm_id, business_type=BusinessType.ACCOUNTING_FIRM
        ).exists():
            return Response({"detail": "This endpoint is available only to accounting firms."}, status=403)

        manager = (
            has_permission(request.user, "accounting.practice.manage", firm_id)
            or has_permission(request.user, "access.role.manage", firm_id)
        )
        with organization_context(firm_id):
            if manager:
                invitations = list(
                    Invitation.objects.filter(
                        kind=Invitation.Kind.ACCOUNTANT_CLIENT,
                        status=Invitation.Status.ACCEPTED,
                        accepted_organization__isnull=False,
                    ).select_related("accepted_organization").order_by("accepted_organization__name")
                )
                client_ids = {
                    item.accepted_organization_id for item in invitations
                }
            else:
                assignments = ClientStaffAssignment.objects.filter(
                    staff_user=request.user,
                    status=ClientStaffAssignment.Status.ACTIVE,
                ).select_related("client_organization")
                client_ids = {item.client_organization_id for item in assignments}
                invitations = list(
                    Invitation.objects.filter(
                        kind=Invitation.Kind.ACCOUNTANT_CLIENT,
                        accepted_organization_id__in=client_ids,
                        status=Invitation.Status.ACCEPTED,
                    ).select_related("accepted_organization")
                )

        invitation_by_client = {
            item.accepted_organization_id: item for item in invitations
        }
        payload = []
        for client_id in sorted(client_ids, key=str):
            with organization_context(client_id):
                grant = AccountantAccessGrant.objects.filter(
                    accountant_organization_id=firm_id,
                    status=AccountantAccessGrant.Status.ACTIVE,
                ).first()
                if grant is None:
                    continue
                effective = sorted(get_permissions(request.user, client_id))
                if not effective:
                    continue
            organization = Organization.objects.filter(pk=client_id).first()
            if organization is None:
                continue
            invitation = invitation_by_client.get(client_id)
            payload.append({
                "id": str(invitation.id if invitation else client_id),
                "email": invitation.email if invitation else "",
                "status": Invitation.Status.ACCEPTED,
                "accepted_at": invitation.accepted_at if invitation else None,
                "accepted_organization_id": str(client_id),
                "accepted_organization_name": organization.name,
                "accepted_organization_business_type": organization.business_type,
                "grant": {
                    "id": str(grant.id),
                    "status": grant.status,
                    "permissions": effective,
                },
            })
        return Response(payload)
