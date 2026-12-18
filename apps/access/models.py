from django.conf import settings
from django.contrib.postgres.fields import ArrayField
from django.core.exceptions import ValidationError
from django.db import models

from apps.core.models import TenantModel


class Role(TenantModel):
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=300, blank=True)
    permissions = ArrayField(models.CharField(max_length=100), default=list, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["organization", "name"], name="role_name_unique_per_org")
        ]

    def __str__(self):
        return self.name


class RoleAssignment(TenantModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    role = models.ForeignKey(Role, on_delete=models.PROTECT, related_name="assignments")

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["organization", "user"], name="one_role_per_user_per_org")
        ]

    def clean(self):
        super().clean()
        if self.role_id and self.organization_id:
            role_org_id = Role.unscoped.filter(id=self.role_id).values_list(
                "organization_id", flat=True
            ).first()
            if role_org_id != self.organization_id:
                raise ValidationError({"role": "The selected role must belong to this organization."})
        if self.user_id and self.organization_id:
            from apps.organizations.models import Membership

            if not Membership.objects.filter(
                user_id=self.user_id,
                organization_id=self.organization_id,
                status=Membership.Status.ACTIVE,
            ).exists():
                raise ValidationError({"user": "The user must have active membership in this organization."})

    def save(self, *args, **kwargs):
        from apps.core.tenancy import get_current_org_id

        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.clean()
        return super().save(*args, **kwargs)


class Invitation(TenantModel):
    """An invitation issued by an organization.

    MEMBER invitations add a person to the issuing organization.
    ACCOUNTANT_CLIENT invitations are issued by an accounting firm to a
    business owner; acceptance records the business organization selected
    by that owner. The separate client-access grant is created by the
    acceptance workflow, not by invitation creation.
    """

    class Kind(models.TextChoices):
        MEMBER = "member", "Organization member"
        ACCOUNTANT_CLIENT = "accountant_client", "Accountant firm client"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        ACCEPTED = "accepted", "Accepted"
        REVOKED = "revoked", "Revoked"
        EXPIRED = "expired", "Expired"

    email = models.EmailField()
    kind = models.CharField(max_length=24, choices=Kind.choices, default=Kind.MEMBER)
    role = models.ForeignKey(
        Role,
        on_delete=models.PROTECT,
        related_name="invitations",
        null=True,
        blank=True,
    )
    requested_permissions = ArrayField(
        models.CharField(max_length=100), default=list, blank=True
    )
    invited_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="sent_invitations",
        null=True,
        blank=True,
    )
    # Only a SHA-256 digest is persisted; the raw token is returned once.
    token_hash = models.CharField(max_length=64, unique=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    expires_at = models.DateTimeField()
    accepted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="accepted_invitations",
        null=True,
        blank=True,
    )
    accepted_organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.SET_NULL,
        related_name="accountant_invitations_received",
        null=True,
        blank=True,
    )
    accepted_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=["organization", "status"], name="invite_org_status_idx"),
            models.Index(fields=["status", "expires_at"], name="invite_status_exp_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "email", "kind"],
                condition=models.Q(status="pending"),
                name="one_pending_invite_per_org_email_kind",
            )
        ]

    def clean(self):
        super().clean()
        if self.role_id and self.organization_id:
            role_org_id = Role.unscoped.filter(id=self.role_id).values_list(
                "organization_id", flat=True
            ).first()
            if role_org_id != self.organization_id:
                raise ValidationError({"role": "The selected role must belong to the issuing organization."})
        if self.kind == self.Kind.ACCOUNTANT_CLIENT and self.role_id:
            raise ValidationError({"role": "Accountant-client invitations do not assign a staff role."})
        if self.kind == self.Kind.MEMBER and self.accepted_organization_id:
            raise ValidationError(
                {"accepted_organization": "Only accountant-client invitations can reference a client organization."}
            )

    def save(self, *args, **kwargs):
        from apps.core.tenancy import get_current_org_id

        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.clean()
        return super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.email} ({self.get_kind_display()})"


class AccountantAccessGrant(TenantModel):
    """Client-owned authorization for an accounting firm to access this company."""

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        REVOKED = "revoked", "Revoked"

    accountant_organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.PROTECT,
        related_name="client_access_grants",
    )
    permissions = ArrayField(models.CharField(max_length=100), default=list, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE)
    granted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="accountant_access_grants_created",
    )
    revoked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="accountant_access_grants_revoked",
        null=True,
        blank=True,
    )
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "accountant_organization"],
                name="one_accountant_grant_per_client_firm",
            )
        ]
        indexes = [
            models.Index(fields=["organization", "status"], name="acct_grant_client_status_idx"),
        ]

    def clean(self):
        super().clean()
        if self.organization_id and self.accountant_organization_id == self.organization_id:
            raise ValidationError("A company cannot grant accountant access to itself.")
        if self.granted_by_id and self.organization_id:
            from apps.organizations.models import Membership

            if not Membership.objects.filter(
                user_id=self.granted_by_id,
                organization_id=self.organization_id,
                status=Membership.Status.ACTIVE,
            ).exists():
                raise ValidationError({"granted_by": "The grantor must be an active member of the client company."})

    def save(self, *args, **kwargs):
        from apps.core.tenancy import get_current_org_id

        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.clean()
        return super().save(*args, **kwargs)


class AccountingPracticeAssignment(TenantModel):
    """Firm-owned, client-approved access assignment for one practice staff member."""

    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        REVOKED = "revoked", "Revoked"

    client_organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.PROTECT,
        related_name="accounting_practice_assignments",
    )
    staff = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="accounting_practice_assignments",
    )
    permissions = ArrayField(models.CharField(max_length=100), default=list, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE)
    assigned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="accounting_practice_assignments_created",
    )
    revoked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="accounting_practice_assignments_revoked",
        null=True,
        blank=True,
    )
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "client_organization", "staff"],
                name="one_practice_assignment_per_client_staff",
            )
        ]
        indexes = [
            models.Index(
                fields=["organization", "client_organization", "status"],
                name="practice_assign_client_idx",
            ),
            models.Index(
                fields=["organization", "staff", "status"],
                name="practice_assign_staff_idx",
            ),
        ]

    def clean(self):
        super().clean()
        from apps.organizations.models import BusinessType, Membership, Organization
        from apps.access.models import AccountantAccessGrant, RoleAssignment
        from apps.core.tenancy import organization_context

        firm = Organization.objects.filter(pk=self.organization_id).first()
        if firm is None or firm.business_type != BusinessType.ACCOUNTING_FIRM:
            raise ValidationError({"organization": "Assignments must belong to an accounting firm."})
        if self.client_organization_id == self.organization_id:
            raise ValidationError({"client_organization": "A firm cannot assign itself as a client."})
        if self.status == self.Status.ACTIVE:
            if not self.permissions:
                raise ValidationError({"permissions": "An active assignment must include at least one client permission."})
            if self._state.adding and not Membership.objects.filter(
                organization_id=self.organization_id,
                user_id=self.assigned_by_id,
                status=Membership.Status.ACTIVE,
            ).exists():
                raise ValidationError({"assigned_by": "The assigning user must be an active firm member."})
            if not Membership.objects.filter(
                organization_id=self.organization_id,
                user_id=self.staff_id,
                status=Membership.Status.ACTIVE,
            ).exists():
                raise ValidationError({"staff": "The staff member must have active membership in this firm."})
            role_assignment = RoleAssignment.objects.filter(
                organization_id=self.organization_id,
                user_id=self.staff_id,
            ).select_related("role").first()
            if role_assignment is None:
                raise ValidationError({"staff": "The staff member must have a firm role before assignment."})
            with organization_context(self.client_organization_id):
                grant = AccountantAccessGrant.objects.filter(
                    organization_id=self.client_organization_id,
                    accountant_organization_id=self.organization_id,
                    status=AccountantAccessGrant.Status.ACTIVE,
                ).first()
            if grant is None:
                raise ValidationError({"client_organization": "The client has not granted active access to this firm."})
            requested = set(self.permissions or [])
            if not requested or not requested.issubset(set(grant.permissions or [])):
                raise ValidationError({"permissions": "Choose permissions explicitly approved by the client owner."})
            role_permissions = set(role_assignment.role.permissions or [])
            if "*" not in role_permissions and not requested.issubset(role_permissions):
                raise ValidationError({"permissions": "Assignments cannot exceed the staff member's firm role."})

    def save(self, *args, **kwargs):
        from apps.core.tenancy import get_current_org_id

        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.clean()
        return super().save(*args, **kwargs)


class AccountingPracticeReview(TenantModel):
    """A review record owned by the firm; the client journal remains in its tenant."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        IN_REVIEW = "in_review", "In review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Changes requested"

    client_organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.PROTECT,
        related_name="accounting_practice_reviews",
    )
    journal_id = models.UUIDField()
    journal_reference = models.CharField(max_length=50, blank=True)
    journal_date = models.DateField()
    journal_description = models.CharField(max_length=255)
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="accounting_practice_reviews_assigned",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="accounting_practice_reviews_created",
    )
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PENDING)
    review_notes = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="accounting_practice_reviews_decided",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "client_organization", "journal_id"],
                name="one_practice_review_per_client_journal",
            )
        ]
        indexes = [
            models.Index(
                fields=["organization", "status", "created_at"],
                name="practice_review_status_idx",
            ),
            models.Index(
                fields=["organization", "assigned_to", "status"],
                name="practice_review_assignee_idx",
            ),
        ]
        ordering = ["status", "-created_at"]

    def clean(self):
        super().clean()
        from apps.organizations.models import BusinessType, Membership, Organization

        firm = Organization.objects.filter(pk=self.organization_id).first()
        if firm is None or firm.business_type != BusinessType.ACCOUNTING_FIRM:
            raise ValidationError({"organization": "Review records must belong to an accounting firm."})
        if self.client_organization_id == self.organization_id:
            raise ValidationError({"client_organization": "A firm cannot review its own client ledger as an external client."})
        if self._state.adding:
            for field, user_id in (("assigned_to", self.assigned_to_id), ("created_by", self.created_by_id)):
                if user_id and not Membership.objects.filter(
                    organization_id=self.organization_id,
                    user_id=user_id,
                    status=Membership.Status.ACTIVE,
                ).exists():
                    raise ValidationError({field: "The user must be an active member of this firm."})

    def save(self, *args, **kwargs):
        from apps.core.tenancy import get_current_org_id

        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        self.clean()
        return super().save(*args, **kwargs)
