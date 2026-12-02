from django.db import transaction
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.drf import require
from apps.access.models import Role, RoleAssignment
from apps.access.permissions import ALL
from apps.access.services import get_permissions
from apps.core.tenancy import get_current_org_id
from apps.organizations.models import Membership, Organization


class OrganizationProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = (
            "id",
            "name",
            "legal_name",
            "country",
            "base_currency",
            "fiscal_year_start_month",
        )
        read_only_fields = ("id",)

    def validate_country(self, value):
        value = value.strip().upper()
        if len(value) != 2 or not value.isalpha():
            raise serializers.ValidationError("Use a two-letter country code.")
        return value

    def validate_base_currency(self, value):
        value = value.strip().upper()
        if len(value) != 3 or not value.isalpha():
            raise serializers.ValidationError("Use a three-letter currency code.")
        return value

    def validate_fiscal_year_start_month(self, value):
        if not 1 <= value <= 12:
            raise serializers.ValidationError("Choose a month from 1 to 12.")
        return value


class OrganizationMemberUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(
        choices=(Membership.Status.ACTIVE, Membership.Status.SUSPENDED),
        required=False,
    )
    role_id = serializers.UUIDField(required=False)

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError("Provide a status or role_id to update.")
        return attrs


def _active_admin_count(organization_id):
    return (
        RoleAssignment.objects.filter(
            organization_id=organization_id,
            role__permissions__contains=["*"],
            user__memberships__organization_id=organization_id,
            user__memberships__status=Membership.Status.ACTIVE,
        )
        .values("user_id")
        .distinct()
        .count()
    )


def _member_payload(membership, assignment):
    role = assignment.role if assignment else None
    return {
        "id": str(membership.id),
        "user_id": str(membership.user_id),
        "email": membership.user.email,
        "full_name": membership.user.full_name,
        "status": membership.status,
        "role_id": str(role.id) if role else None,
        "role_name": role.name if role else None,
        "joined_at": membership.created_at,
    }


class OrganizationProfileView(APIView):
    permission_classes = [IsAuthenticated, require("access.role.manage")]

    def get_object(self):
        organization_id = get_current_org_id()
        if organization_id is None:
            return None
        return Organization.objects.filter(pk=organization_id).first()

    def get(self, request):
        organization = self.get_object()
        if organization is None:
            return Response({"detail": "Select an organization first."}, status=400)
        return Response(OrganizationProfileSerializer(organization).data)

    def patch(self, request):
        organization = self.get_object()
        if organization is None:
            return Response({"detail": "Select an organization first."}, status=400)
        serializer = OrganizationProfileSerializer(
            organization, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        organization = serializer.save()
        return Response(OrganizationProfileSerializer(organization).data)


class OrganizationMemberListView(APIView):
    permission_classes = [IsAuthenticated, require("access.role.manage")]

    def get(self, request):
        organization_id = get_current_org_id()
        if organization_id is None:
            return Response({"detail": "Select an organization first."}, status=400)

        memberships = (
            Membership.objects.filter(organization_id=organization_id)
            .select_related("user")
            .order_by("user__email", "id")
        )
        assignments = {
            item.user_id: item
            for item in RoleAssignment.objects.filter(
                organization_id=organization_id
            ).select_related("role")
        }
        return Response(
            [
                _member_payload(member, assignments.get(member.user_id))
                for member in memberships
            ]
        )


class OrganizationMemberDetailView(APIView):
    permission_classes = [IsAuthenticated, require("access.role.manage")]

    def patch(self, request, membership_id):
        organization_id = get_current_org_id()
        if organization_id is None:
            return Response({"detail": "Select an organization first."}, status=400)

        serializer = OrganizationMemberUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data

        with transaction.atomic():
            # Serialize member-administration changes for this company so two
            # simultaneous requests cannot remove its final administrator.
            Organization.objects.select_for_update().get(pk=organization_id)
            try:
                membership = (
                    Membership.objects.select_for_update()
                    .select_related("user")
                    .get(pk=membership_id, organization_id=organization_id)
                )
            except Membership.DoesNotExist:
                return Response({"detail": "Member not found."}, status=404)

            if membership.status == Membership.Status.REMOVED:
                return Response({"detail": "Removed memberships cannot be changed."}, status=400)

            assignment = (
                RoleAssignment.objects.select_for_update()
                .select_related("role")
                .filter(user_id=membership.user_id, organization_id=organization_id)
                .first()
            )
            selected_role = None
            if "role_id" in values:
                selected_role = Role.objects.filter(
                    pk=values["role_id"], organization_id=organization_id
                ).first()
                if selected_role is None:
                    raise serializers.ValidationError(
                        {"role_id": "Choose a role belonging to this organization."}
                    )
                actor_permissions = get_permissions(request.user, organization_id)
                if ALL not in actor_permissions and not set(selected_role.permissions).issubset(actor_permissions):
                    raise PermissionDenied(
                        "You cannot assign a role with more permissions than your own."
                    )

            new_status = values.get("status", membership.status)
            if membership.user_id == request.user.id and new_status != Membership.Status.ACTIVE:
                raise serializers.ValidationError(
                    {"status": "You cannot suspend your own active membership."}
                )

            if "role_id" in values and new_status != Membership.Status.ACTIVE:
                raise serializers.ValidationError(
                    {"role_id": "Reactivate the member before changing their role."}
                )

            current_is_admin = bool(
                assignment and "*" in (assignment.role.permissions or [])
            )
            remains_admin = (
                "*" in (selected_role.permissions or [])
                if selected_role is not None
                else current_is_admin
            )
            removes_active_admin = (
                membership.status == Membership.Status.ACTIVE
                and current_is_admin
                and (new_status != Membership.Status.ACTIVE or not remains_admin)
            )
            if removes_active_admin and _active_admin_count(organization_id) <= 1:
                raise serializers.ValidationError(
                    {"detail": "The organization must retain at least one active administrator."}
                )

            if new_status != membership.status:
                membership.status = new_status
                membership.save(update_fields=["status"])

            if selected_role is not None:
                RoleAssignment.objects.update_or_create(
                    user_id=membership.user_id,
                    organization_id=organization_id,
                    defaults={"role": selected_role},
                )

            assignment = (
                RoleAssignment.objects.select_related("role")
                .filter(user_id=membership.user_id, organization_id=organization_id)
                .first()
            )
            return Response(_member_payload(membership, assignment), status=status.HTTP_200_OK)
