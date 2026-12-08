from django.db import migrations


SITE_READ_ALL = [
    "construction.site.view", "construction.site.view_all",
    "construction.diary.view", "construction.diary.view_all",
]
SITE_MANAGE = [
    "construction.site.manage", "construction.diary.prepare",
    "construction.diary.submit", "construction.diary.approve",
    "construction.diary.correct",
]
SITE_MANAGER = [
    "construction.site.view", "construction.diary.view",
    "construction.diary.prepare", "construction.diary.submit",
]


def _set_organization_context(schema_editor, organization_id):
    # FORCE ROW LEVEL SECURITY applies even to the table owner. Migrations run
    # outside request middleware, so establish the tenant explicitly.
    if schema_editor.connection.vendor == "postgresql":
        with schema_editor.connection.cursor() as cursor:
            cursor.execute(
                "SELECT set_config('app.current_org', %s, true)",
                [str(organization_id)],
            )


def add_site_diary_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    Organization = apps.get_model("organizations", "Organization")

    for organization in Organization.objects.all().iterator():
        _set_organization_context(schema_editor, organization.pk)

        manager_roles = Role._base_manager.filter(
            organization_id=organization.pk, name="Manager"
        )
        for role in manager_roles:
            role.permissions = sorted(
                set(role.permissions or []) | set(SITE_READ_ALL + SITE_MANAGE)
            )
            role.save(update_fields=["permissions"])

        accountant_roles = Role._base_manager.filter(
            organization_id=organization.pk, name__in=["Accountant", "Auditor"]
        )
        for role in accountant_roles:
            role.permissions = sorted(
                set(role.permissions or []) | set(SITE_READ_ALL)
            )
            role.save(update_fields=["permissions"])

        role, created = Role._base_manager.get_or_create(
            organization_id=organization.pk,
            name="Site Manager",
            defaults={
                "description": "Assigned-site access: prepares and submits site diaries without accounting permissions",
                "permissions": SITE_MANAGER,
            },
        )
        if not created:
            role.permissions = sorted(
                set(role.permissions or []) | set(SITE_MANAGER)
            )
            role.save(update_fields=["permissions"])


def remove_site_diary_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    Organization = apps.get_model("organizations", "Organization")
    remove = set(SITE_READ_ALL + SITE_MANAGE + SITE_MANAGER)

    for organization in Organization.objects.all().iterator():
        _set_organization_context(schema_editor, organization.pk)
        roles = Role._base_manager.filter(organization_id=organization.pk)
        for role in roles:
            role.permissions = [
                code for code in (role.permissions or []) if code not in remove
            ]
            role.save(update_fields=["permissions"])
        Role._base_manager.filter(
            organization_id=organization.pk, name="Site Manager"
        ).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0006_inventory_foundation_permissions"),
        ("construction", "0004_project_sites_diaries"),
    ]

    operations = [
        migrations.RunPython(
            add_site_diary_permissions,
            remove_site_diary_permissions,
        )
    ]
