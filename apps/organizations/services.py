from datetime import timedelta

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.core.tenancy import organization_context
from apps.organizations.models import BusinessTypeChange, Organization


BUSINESS_TYPE_CHANGE_WINDOW = timedelta(days=4)


@transaction.atomic
def change_business_type(*, organization_id, new_business_type, actor, platform_admin=False, reason=""):
    organization = Organization.objects.select_for_update().get(pk=organization_id)
    if new_business_type not in Organization._meta.get_field("business_type").choices:
        valid_values = {value for value, _label in Organization._meta.get_field("business_type").choices}
        if new_business_type not in valid_values:
            raise ValidationError({"business_type": "Choose a supported business type."})

    if new_business_type == organization.business_type:
        return organization

    deadline = organization.business_type_registered_at + BUSINESS_TYPE_CHANGE_WINDOW
    if not platform_admin and timezone.now() > deadline:
        raise ValidationError({
            "business_type": "The four-day business-type change period has expired. Contact Leznard support to request a change."
        })

    previous = organization.business_type
    organization.business_type = new_business_type
    organization.save(update_fields=["business_type", "updated_at"])

    with organization_context(organization.id):
        BusinessTypeChange.objects.create(
            organization=organization,
            previous_business_type=previous,
            new_business_type=new_business_type,
            changed_by=actor,
            source=(
                BusinessTypeChange.Source.PLATFORM_ADMIN
                if platform_admin else BusinessTypeChange.Source.OWNER
            ),
            reason=reason[:500],
        )
    return organization
