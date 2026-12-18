from django.db import migrations


PERMISSION = "accounting.practice.manage"


def add_practice_management_permission(apps, schema_editor):
    Organization = apps.get_model("organizations", "Organization")
    Role = apps.get_model("access", "Role")
    from apps.core.tenancy import organization_context

    for organization in Organization.objects.filter(business_type="accounting_firm").iterator():
        with organization_context(organization.pk):
            for role in Role.objects.filter(organization_id=organization.pk, name="Manager"):
                permissions = list(role.permissions or [])
                if PERMISSION not in permissions:
                    role.permissions = permissions + [PERMISSION]
                    role.save(update_fields=["permissions", "updated_at"])


def remove_practice_management_permission(apps, schema_editor):
    Organization = apps.get_model("organizations", "Organization")
    Role = apps.get_model("access", "Role")
    from apps.core.tenancy import organization_context

    for organization in Organization.objects.filter(business_type="accounting_firm").iterator():
        with organization_context(organization.pk):
            for role in Role.objects.filter(organization_id=organization.pk, name="Manager"):
                permissions = [code for code in (role.permissions or []) if code != PERMISSION]
                if permissions != list(role.permissions or []):
                    role.permissions = permissions
                    role.save(update_fields=["permissions", "updated_at"])


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0011_client_journal_review"),
        ("organizations", "0002_business_type_policy"),
    ]

    operations = [
        migrations.RunPython(
            add_practice_management_permission,
            remove_practice_management_permission,
        ),
    ]
