from django.db import migrations


NEW_PERMISSIONS = [
    "accounting_practice.assignment.view",
    "accounting_practice.assignment.manage",
    "accounting_practice.client_access.view_all",
    "accounting_practice.review.view",
    "accounting_practice.review.manage",
    "accounting_practice.review.decide",
    "access.user.invite",
    "access.role.manage",
    "accounting.journal.post",
    "accounting.period.close",
]


def add_practice_permissions(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    Organization = apps.get_model("organizations", "Organization")
    Role = apps.get_model("access", "Role")
    for organization in Organization.objects.all().iterator():
        with schema_editor.connection.cursor() as cursor:
            cursor.execute("SELECT set_config('app.current_org', %s, true)", [str(organization.pk)])
        roles = Role._base_manager.filter(organization_id=organization.pk)
        for role in roles:
            if organization.business_type == "accounting_firm" and role.name == "Manager":
                role.permissions = sorted(set(role.permissions or []) | set(NEW_PERMISSIONS))
                role.save(update_fields=["permissions"])
            elif organization.business_type == "accounting_firm" and role.name == "Accountant":
                additions = [
                    "accounting_practice.assignment.view",
                    "accounting_practice.review.view",
                    "accounting_practice.review.decide",
                ]
                role.permissions = sorted(set(role.permissions or []) | set(additions))
                role.save(update_fields=["permissions"])


def remove_practice_permissions(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    Organization = apps.get_model("organizations", "Organization")
    Role = apps.get_model("access", "Role")
    remove = set(NEW_PERMISSIONS)
    for organization in Organization.objects.all().iterator():
        with schema_editor.connection.cursor() as cursor:
            cursor.execute("SELECT set_config('app.current_org', %s, true)", [str(organization.pk)])
        for role in Role._base_manager.filter(organization_id=organization.pk):
            role.permissions = [code for code in (role.permissions or []) if code not in remove]
            role.save(update_fields=["permissions"])


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0010_accountingpracticeassignment"),
    ]

    operations = [
        migrations.RunPython(add_practice_permissions, remove_practice_permissions),
    ]
