from django.contrib.auth import authenticate, login, logout
from django.core.exceptions import PermissionDenied, ValidationError as DjangoValidationError
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.drf import require
from apps.audit.services import record_event
from apps.access.models import AccountantAccessGrant, Invitation, Role
from apps.access.services import (
    accept_accountant_invitation,
    accept_member_invitation,
    create_accountant_invitation,
    create_member_invitation,
    get_permissions,
    revoke_accountant_access,
    revoke_accountant_invitation,
)
from apps.accounting.models import AccountingPeriod
from apps.accounting.periods import close_period, reopen_period
from apps.accounting.reports import income_statement, trial_balance
from apps.core.tenancy import get_current_org_id, organization_context
from apps.organizations.models import Membership

from .registration import create_company_for_user, register_company
from .serializers import (
    AcceptAccountantInvitationSerializer,
    AcceptMemberInvitationSerializer,
    AccountantInvitationSerializer,
    CreateCompanySerializer,
    LoginSerializer,
    MemberInvitationSerializer,
    RegisterSerializer,
)


def _service_error_response(exc):
    if isinstance(exc, PermissionDenied):
        return Response({"error": {"message": str(exc)}}, status=status.HTTP_403_FORBIDDEN)
    if isinstance(exc, DjangoValidationError):
        detail = getattr(exc, "message_dict", None) or getattr(exc, "messages", [str(exc)])
        return Response({"error": {"details": detail}}, status=status.HTTP_400_BAD_REQUEST)
    raise exc


class MeView(APIView):
    def get(self, request):
        memberships = request.user.memberships.filter(
            status=Membership.Status.ACTIVE
        ).select_related("organization")
        active = get_current_org_id()
        return Response(
            {
                "email": request.user.email,
                "full_name": request.user.full_name,
                "organizations": [
                    {
                        "id": str(m.organization_id),
                        "name": m.organization.name,
                        "business_type": m.organization.business_type,
                        "business_type_registered_at": m.organization.business_type_registered_at,
                    }
                    for m in memberships
                ],
                "active_organization": str(active) if active else None,
                "permissions": sorted(
                    get_permissions(request.user, organization_id=active)
                ),
            }
        )


class RoleListView(APIView):
    permission_classes = [IsAuthenticated, require("access.role.manage")]

    def get(self, request):
        roles = Role.objects.order_by("name")
        return Response(
            [
                {
                    "id": str(r.id),
                    "name": r.name,
                    "description": r.description,
                    "permissions": r.permissions,
                }
                for r in roles
            ]
        )


class RegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user, organization = register_company(**serializer.validated_data)
        with organization_context(organization.id):
            record_event(
                actor=user,
                action="organization.created",
                description="Organization was created during account registration.",
                object_type="organization",
                object_id=organization.id,
                metadata={"business_type": organization.business_type},
                request=request,
            )
        login(request._request, user)
        return Response(
            {
                "user": {"id": str(user.id), "email": user.email},
                "organization": {
                    "id": str(organization.id),
                    "name": organization.name,
                    "business_type": organization.business_type,
                    "business_type_registered_at": organization.business_type_registered_at,
                },
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = authenticate(
            request._request,
            username=serializer.validated_data["email"].lower(),
            password=serializer.validated_data["password"],
        )
        if user is None:
            return Response(
                {"error": {"message": "Invalid email or password."}},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        login(request._request, user)
        memberships = user.memberships.filter(
            status=Membership.Status.ACTIVE
        ).select_related("organization")
        return Response(
            {
                "user": {"id": str(user.id), "email": user.email},
                "organizations": [
                    {
                        "id": str(m.organization_id),
                        "name": m.organization.name,
                        "business_type": m.organization.business_type,
                        "business_type_registered_at": m.organization.business_type_registered_at,
                    }
                    for m in memberships
                ],
            }
        )


class LogoutView(APIView):
    def post(self, request):
        logout(request._request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class CreateAccountantInvitationView(APIView):
    permission_classes = [IsAuthenticated, require("access.user.invite")]

    def post(self, request):
        serializer = AccountantInvitationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            invitation, token = create_accountant_invitation(
                invited_by=request.user,
                **serializer.validated_data,
            )
        except (PermissionDenied, DjangoValidationError) as exc:
            return _service_error_response(exc)
        record_event(
            actor=request.user, action="accountant.invitation.created",
            description=f"Accountant access invitation created for {invitation.email}.",
            object_type="accountant_invitation", object_id=invitation.id,
            metadata={"email": invitation.email, "requested_permissions": invitation.requested_permissions},
            request=request,
        )
        return Response(
            {
                "invitation_id": str(invitation.id),
                "email": invitation.email,
                "expires_at": invitation.expires_at,
                # The raw token is returned once; only its hash is stored.
                "token": token,
            },
            status=status.HTTP_201_CREATED,
        )


class AcceptAccountantInvitationView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = AcceptAccountantInvitationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            grant = accept_accountant_invitation(
                accepted_by=request.user,
                **serializer.validated_data,
            )
        except (PermissionDenied, DjangoValidationError) as exc:
            return _service_error_response(exc)
        record_event(
            actor=request.user, action="accountant.access.granted",
            description="An accounting firm was granted access to this organization.",
            object_type="accountant_access_grant", object_id=grant.id,
            metadata={"accountant_organization_id": str(grant.accountant_organization_id), "permissions": grant.permissions},
            request=request,
        )
        return Response(
            {
                "grant_id": str(grant.id),
                "client_organization_id": str(grant.organization_id),
                "accountant_organization_id": str(grant.accountant_organization_id),
                "permissions": grant.permissions,
                "status": grant.status,
            },
            status=status.HTTP_201_CREATED,
        )


class RevokeAccountantAccessView(APIView):
    permission_classes = [IsAuthenticated, require("access.role.manage")]

    def post(self, request, grant_id):
        try:
            grant = revoke_accountant_access(
                grant_id=grant_id,
                revoked_by=request.user,
            )
        except (PermissionDenied, DjangoValidationError) as exc:
            return _service_error_response(exc)
        except AccountantAccessGrant.DoesNotExist:
            return Response(
                {"error": {"message": "Access grant not found."}},
                status=status.HTTP_404_NOT_FOUND,
            )
        record_event(
            actor=request.user, action="accountant.access.revoked",
            description="Accounting firm access was revoked.",
            object_type="accountant_access_grant", object_id=grant.id,
            metadata={"accountant_organization_id": str(grant.accountant_organization_id)},
            request=request,
        )
        return Response(
            {"grant_id": str(grant.id), "status": grant.status},
            status=status.HTTP_200_OK,
        )



class RevokeAccountantInvitationView(APIView):
    permission_classes = [IsAuthenticated, require("access.user.invite")]

    def post(self, request, invitation_id):
        try:
            invitation = revoke_accountant_invitation(
                invitation_id=invitation_id,
                revoked_by=request.user,
            )
        except (PermissionDenied, DjangoValidationError) as exc:
            return _service_error_response(exc)
        except Invitation.DoesNotExist:
            return Response(
                {"error": {"message": "Invitation not found."}},
                status=status.HTTP_404_NOT_FOUND,
            )
        is_accountant_invitation = invitation.kind == Invitation.Kind.ACCOUNTANT_CLIENT
        record_event(
            actor=request.user,
            action=(
                "accountant.invitation.revoked"
                if is_accountant_invitation else "organization.member.invitation.revoked"
            ),
            description=f"Invitation for {invitation.email} was revoked.",
            object_type=(
                "accountant_invitation" if is_accountant_invitation else "member_invitation"
            ),
            object_id=invitation.id,
            metadata={"email": invitation.email},
            request=request,
        )
        return Response(
            {"invitation_id": str(invitation.id), "status": invitation.status},
            status=status.HTTP_200_OK,
        )



class AccountantInvitationListView(APIView):
    permission_classes = [IsAuthenticated, require("access.user.invite")]

    def get(self, request):
        firm_id = get_current_org_id()
        invitations = Invitation.objects.filter(
            kind=Invitation.Kind.ACCOUNTANT_CLIENT
        ).select_related("accepted_organization").order_by("-created_at")
        payload = []
        for item in invitations:
            accepted_organization = item.accepted_organization
            grant_payload = None
            if accepted_organization is not None:
                # Grants are owned by the client tenant. Switch into that tenant
                # explicitly and return only the grant belonging to this firm.
                with organization_context(accepted_organization.id):
                    grant = AccountantAccessGrant.objects.filter(
                        accountant_organization_id=firm_id
                    ).first()
                if grant is not None:
                    grant_payload = {
                        "id": str(grant.id),
                        "status": grant.status,
                        "permissions": grant.permissions,
                    }
            payload.append({
                "id": str(item.id),
                "email": item.email,
                "status": item.status,
                "requested_permissions": item.requested_permissions,
                "expires_at": item.expires_at,
                "accepted_at": item.accepted_at,
                "accepted_organization_id": (
                    str(item.accepted_organization_id)
                    if item.accepted_organization_id else None
                ),
                "accepted_organization_name": (
                    accepted_organization.name if accepted_organization else None
                ),
                "accepted_organization_base_currency": (
                    accepted_organization.base_currency if accepted_organization else None
                ),
                "accepted_organization_business_type": (
                    accepted_organization.business_type if accepted_organization else None
                ),
                "grant": grant_payload,
            })
        return Response(payload)


class AccountantAccessGrantListView(APIView):
    permission_classes = [IsAuthenticated, require("access.role.manage")]

    def get(self, request):
        grants = AccountantAccessGrant.objects.select_related(
            "accountant_organization", "granted_by", "revoked_by"
        ).order_by("-created_at")
        return Response(
            [
                {
                    "id": str(grant.id),
                    "accountant_organization_id": str(grant.accountant_organization_id),
                    "accountant_organization_name": grant.accountant_organization.name,
                    "permissions": grant.permissions,
                    "status": grant.status,
                    "granted_by": grant.granted_by.email,
                    "revoked_by": grant.revoked_by.email if grant.revoked_by else None,
                    "revoked_at": grant.revoked_at,
                }
                for grant in grants
            ]
        )



class CreateCompanyView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = CreateCompanySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        organization = create_company_for_user(
            user=request.user,
            **serializer.validated_data,
        )
        with organization_context(organization.id):
            record_event(
                actor=request.user,
                action="organization.created",
                description="Organization was created.",
                object_type="organization",
                object_id=organization.id,
                metadata={"business_type": organization.business_type},
                request=request,
            )
        return Response(
            {
                "organization": {
                    "id": str(organization.id),
                    "name": organization.name,
                    "country": organization.country,
                    "base_currency": organization.base_currency,
                    "business_type": organization.business_type,
                    "business_type_registered_at": organization.business_type_registered_at,
                }
            },
            status=status.HTTP_201_CREATED,
        )


class MemberInvitationListCreateView(APIView):
    permission_classes = [IsAuthenticated, require("access.user.invite")]

    def get(self, request):
        invitations = (
            Invitation.objects.filter(kind=Invitation.Kind.MEMBER)
            .select_related("role")
            .order_by("-created_at")
        )
        return Response(
            [
                {
                    "id": str(item.id),
                    "email": item.email,
                    "role": item.role.name if item.role else None,
                    "status": item.status,
                    "expires_at": item.expires_at,
                    "accepted_at": item.accepted_at,
                }
                for item in invitations
            ]
        )

    def post(self, request):
        serializer = MemberInvitationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            invitation, token = create_member_invitation(
                invited_by=request.user, **serializer.validated_data
            )
        except (PermissionDenied, DjangoValidationError) as exc:
            return _service_error_response(exc)
        record_event(
            actor=request.user, action="organization.member.invitation.created",
            description=f"Membership invitation created for {invitation.email}.",
            object_type="member_invitation", object_id=invitation.id,
            metadata={"email": invitation.email, "role": invitation.role.name},
            request=request,
        )
        return Response(
            {
                "invitation_id": str(invitation.id),
                "email": invitation.email,
                "role": invitation.role.name,
                "expires_at": invitation.expires_at,
                # The raw token is returned once; only its hash is stored.
                "token": token,
            },
            status=status.HTTP_201_CREATED,
        )


class AcceptMemberInvitationView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = AcceptMemberInvitationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            user, organization = accept_member_invitation(**serializer.validated_data)
        except (PermissionDenied, DjangoValidationError) as exc:
            return _service_error_response(exc)
        login(request._request, user)
        with organization_context(organization.id):
            record_event(
                actor=user,
                action="organization.member.invitation.accepted",
                description=f"Membership invitation accepted by {user.email}.",
                object_type="organization",
                object_id=organization.id,
                request=request,
            )
        return Response(
            {
                "user": {"id": str(user.id), "email": user.email},
                "organization": {"id": str(organization.id), "name": organization.name},
            },
            status=status.HTTP_201_CREATED,
        )


def _period_payload(period):
    return {
        "id": str(period.id),
        "name": period.name,
        "start_date": period.start_date,
        "end_date": period.end_date,
        "status": period.status,
        "closed_at": period.closed_at,
        "reopened_at": period.reopened_at,
    }


class PeriodListView(APIView):
    permission_classes = [IsAuthenticated, require("accounting.journal.view")]

    def get(self, request):
        return Response([_period_payload(p) for p in AccountingPeriod.objects.order_by("-start_date")])


class _PeriodActionView(APIView):
    permission_classes = [IsAuthenticated, require("accounting.period.close")]
    action = None

    def post(self, request, period_id):
        try:
            period = self.action(period_id, **{self.actor: request.user})
        except (PermissionDenied, DjangoValidationError) as exc:
            return _service_error_response(exc)
        return Response(_period_payload(period))


class ClosePeriodView(_PeriodActionView):
    action = staticmethod(close_period)
    actor = "closed_by"


class ReopenPeriodView(_PeriodActionView):
    action = staticmethod(reopen_period)
    actor = "reopened_by"


def _plain(value):
    """Money as strings, so no precision is lost in JSON."""
    from decimal import Decimal

    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_plain(v) for v in value]
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return value


def _parse_date(raw, field):
    from datetime import date

    try:
        return date.fromisoformat(raw)
    except (TypeError, ValueError):
        raise DjangoValidationError({field: "Use a date like 2026-03-31."})


class TrialBalanceView(APIView):
    permission_classes = [IsAuthenticated, require("reports.report.view")]

    def get(self, request):
        try:
            as_of = _parse_date(request.query_params.get("as_of"), "as_of")
        except DjangoValidationError as exc:
            return _service_error_response(exc)
        return Response(_plain(trial_balance(as_of=as_of)))


class IncomeStatementView(APIView):
    permission_classes = [IsAuthenticated, require("reports.report.view")]

    def get(self, request):
        try:
            start = _parse_date(request.query_params.get("start"), "start")
            end = _parse_date(request.query_params.get("end"), "end")
            if end < start:
                raise DjangoValidationError({"end": "The end date cannot be before the start date."})
        except DjangoValidationError as exc:
            return _service_error_response(exc)
        return Response(_plain(income_statement(start_date=start, end_date=end)))

