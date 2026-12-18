import pytest
from django.test import Client
from django.core.exceptions import PermissionDenied, ValidationError

from apps.access.models import AccountantAccessGrant, ClientJournalReview, Role, RoleAssignment
from apps.access.reviews import decide_journal_review, request_journal_review
from apps.access.services import assign_client_staff, create_default_roles, revoke_client_staff_assignment
from apps.accounting.models import Account, JournalEntry
from apps.accounting.services import create_default_chart_of_accounts, create_journal_entry
from apps.accounts.models import User
from apps.core.tenancy import organization_context
from apps.organizations.models import BusinessType, Membership, Organization

pytestmark = pytest.mark.django_db


def _member(email, organization):
    user = User.objects.create_user(email=email, password="Str0ng-pass-123")
    Membership.objects.create(user=user, organization=organization, status=Membership.Status.ACTIVE)
    return user


def test_review_requires_assigned_reviewer_and_records_decision_history(org_a):
    firm = Organization.objects.create(name="Review Practice", business_type=BusinessType.ACCOUNTING_FIRM)
    owner = _member("review-owner@client.example", org_a)
    manager = _member("review-partner@firm.example", firm)
    reviewer = _member("review-staff@firm.example", firm)
    replacement_reviewer = _member("review-replacement@firm.example", firm)
    observer = _member("review-observer@firm.example", firm)
    with organization_context(firm.id):
        create_default_roles(firm)
        RoleAssignment.objects.create(user=manager, role=Role.objects.get(name="Administrator"))
        RoleAssignment.objects.create(user=reviewer, role=Role.objects.get(name="Accountant"))
        RoleAssignment.objects.create(user=replacement_reviewer, role=Role.objects.get(name="Accountant"))
        RoleAssignment.objects.create(user=observer, role=Role.objects.get(name="Accountant"))
    with organization_context(org_a.id):
        grant = AccountantAccessGrant.objects.create(
            accountant_organization=firm,
            permissions=["accounting.journal.view", "accounting.journal.post", "reports.report.view"],
            granted_by=owner,
        )
        create_default_chart_of_accounts(org_a)
        accounts = list(Account.objects.order_by("code")[:2])
        journal = create_journal_entry(
            org_a,
            entry_date=__import__("datetime").date(2026, 12, 1),
            description="Reviewable draft",
            lines=[
                {"account": accounts[0], "debit": "100", "credit": "0"},
                {"account": accounts[1], "debit": "0", "credit": "100"},
            ],
        )

    with organization_context(firm.id):
        assignment = assign_client_staff(
            client_organization_id=org_a.id,
            staff_user_id=reviewer.id,
            permissions=["accounting.journal.view"],
            assigned_by=manager,
        )
        review = request_journal_review(
            client_organization_id=org_a.id,
            journal_entry_id=journal.id,
            assigned_to_id=reviewer.id,
            requested_by=manager,
        )
        revoke_client_staff_assignment(assignment_id=assignment.id, revoked_by=manager)
        assign_client_staff(
            client_organization_id=org_a.id,
            staff_user_id=replacement_reviewer.id,
            permissions=["accounting.journal.view"],
            assigned_by=manager,
        )
        review = request_journal_review(
            client_organization_id=org_a.id,
            journal_entry_id=journal.id,
            assigned_to_id=replacement_reviewer.id,
            requested_by=manager,
        )
        assert review.assigned_to_id == replacement_reviewer.id
        assert "Reassigned from" in review.events.order_by("created_at", "id").last().comment

    with organization_context(firm.id):
        with pytest.raises(PermissionDenied):
            decide_journal_review(
                review_id=review.id, actor=observer,
                decision=ClientJournalReview.Status.APPROVED, comment="Not assigned",
            )
        with pytest.raises(ValidationError):
            decide_journal_review(
                review_id=review.id, actor=reviewer,
                decision=ClientJournalReview.Status.REJECTED, comment="",
            )
        with pytest.raises(PermissionDenied):
            decide_journal_review(
                review_id=review.id, actor=reviewer,
                decision=ClientJournalReview.Status.APPROVED, comment="Old reviewer",
            )
        decided = decide_journal_review(
            review_id=review.id, actor=replacement_reviewer,
            decision=ClientJournalReview.Status.APPROVED, comment="Reviewed and ready for partner posting.",
        )
        assert decided.status == ClientJournalReview.Status.APPROVED
        assert decided.events.count() == 3

    with organization_context(org_a.id):
        assert JournalEntry.objects.get(pk=journal.id).status == JournalEntry.Status.DRAFT

    manager_client = Client()
    manager_client.force_login(manager)
    visible_reviews = manager_client.get(
        "/api/v1/accounting-practice/reviews/",
        HTTP_X_ORGANIZATION_ID=str(firm.id),
    )
    assert visible_reviews.status_code == 200
    assert len(visible_reviews.json()) == 1

    with organization_context(org_a.id):
        grant.status = AccountantAccessGrant.Status.REVOKED
        grant.save(update_fields=["status", "updated_at"])
    hidden_reviews = manager_client.get(
        "/api/v1/accounting-practice/reviews/",
        HTTP_X_ORGANIZATION_ID=str(firm.id),
    )
    assert hidden_reviews.status_code == 200
    assert hidden_reviews.json() == []


def test_unassigned_staff_cannot_review_client_journal(org_a):
    firm = Organization.objects.create(name="Other Practice", business_type=BusinessType.ACCOUNTING_FIRM)
    owner = _member("review-owner2@client.example", org_a)
    manager = _member("review-partner2@firm.example", firm)
    staff = _member("review-staff2@firm.example", firm)
    with organization_context(firm.id):
        create_default_roles(firm)
        RoleAssignment.objects.create(user=manager, role=Role.objects.get(name="Administrator"))
        RoleAssignment.objects.create(user=staff, role=Role.objects.get(name="Accountant"))
    with organization_context(org_a.id):
        AccountantAccessGrant.objects.create(
            accountant_organization=firm, permissions=["accounting.journal.view"], granted_by=owner
        )
    with organization_context(firm.id):
        with pytest.raises(ValidationError):
            request_journal_review(
                client_organization_id=org_a.id,
                journal_entry_id="00000000-0000-0000-0000-000000000001",
                assigned_to_id=staff.id,
                requested_by=manager,
            )
