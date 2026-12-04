from datetime import timedelta

import pytest
from django.utils import timezone

from apps.accounts.models import User
from apps.core.tenancy import organization_context
from apps.organizations.models import BusinessTypeChange, Organization

pytestmark = pytest.mark.django_db


def register_company(client, **overrides):
    payload = {
        "email": "business-owner@example.com",
        "password": "Str0ng-pass-123",
        "full_name": "Business Owner",
        "company_name": "Example Company",
        "business_type": "real_estate",
    }
    payload.update(overrides)
    response = client.post("/api/v1/register/", payload, content_type="application/json")
    assert response.status_code == 201, response.content
    return User.objects.get(email=payload["email"]).memberships.get().organization


def test_registration_persists_selected_business_type_and_timestamp(client):
    organization = register_company(client)

    assert organization.business_type == "real_estate"
    assert organization.business_type_registered_at is not None
    assert abs((timezone.now() - organization.business_type_registered_at).total_seconds()) < 10


def test_owner_can_change_business_type_within_four_days_and_history_is_recorded(client):
    organization = register_company(client)
    response = client.patch(
        "/api/v1/organizations/current/",
        {"business_type": "construction", "business_type_reason": "The company now undertakes civil works."},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(organization.id),
    )

    assert response.status_code == 200, response.content
    organization.refresh_from_db()
    assert organization.business_type == "construction"
    with organization_context(organization.id):
        change = BusinessTypeChange.objects.get()
    assert change.previous_business_type == "real_estate"
    assert change.new_business_type == "construction"
    assert change.source == BusinessTypeChange.Source.OWNER
    assert change.changed_by.email == "business-owner@example.com"


def test_owner_cannot_change_business_type_after_four_days(client):
    organization = register_company(client)
    Organization.objects.filter(pk=organization.pk).update(
        business_type_registered_at=timezone.now() - timedelta(days=4, minutes=1)
    )

    response = client.patch(
        "/api/v1/organizations/current/",
        {"business_type": "construction"},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(organization.id),
    )

    assert response.status_code == 400, response.content
    organization.refresh_from_db()
    assert organization.business_type == "real_estate"
    with organization_context(organization.id):
        assert BusinessTypeChange.objects.count() == 0


def test_platform_superuser_can_override_expired_business_type(client):
    organization = register_company(client)
    Organization.objects.filter(pk=organization.pk).update(
        business_type_registered_at=timezone.now() - timedelta(days=10)
    )
    admin = User.objects.create_superuser(
        email="platform-admin@example.com",
        password="Str0ng-pass-123",
        full_name="Platform Admin",
    )
    client.force_login(admin)

    response = client.post(
        f"/api/v1/platform/organizations/{organization.id}/business-type/",
        {"business_type": "logistics", "reason": "Approved support request #123."},
        content_type="application/json",
    )

    assert response.status_code == 200, response.content
    organization.refresh_from_db()
    assert organization.business_type == "logistics"
    with organization_context(organization.id):
        change = BusinessTypeChange.objects.get()
    assert change.source == BusinessTypeChange.Source.PLATFORM_ADMIN
    assert change.changed_by == admin


def test_non_superuser_cannot_use_platform_business_type_override(client):
    organization = register_company(client)
    response = client.post(
        f"/api/v1/platform/organizations/{organization.id}/business-type/",
        {"business_type": "logistics"},
        content_type="application/json",
        HTTP_X_ORGANIZATION_ID=str(organization.id),
    )
    assert response.status_code == 403
