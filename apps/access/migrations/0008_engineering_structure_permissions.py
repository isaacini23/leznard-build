from django.db import migrations


READ = ["construction.engineering.structure.view"]
MANAGE = ["construction.engineering.structure.manage"]


def _set_organization_context(schema_editor, organization_id):
    # FORCE ROW LEVEL SECURITY also applies to the migration database owner.
    # Migrations do not run through tenant middleware, so set the tenant locally.
    if schema_editor.connection.vendor == "postgresql":
        with schema_editor.connection.cursor() as cursor:
            cursor.execute(
                "SELECT set_config('app.current_org', %s, true)",
                [str(organization_id)],
            )


def add_engineering_structure_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    Organization = apps.get_model("organizations", "Organization")

    for organization in Organization.objects.all().iterator():
        _set_organization_context(schema_editor, organization.pk)
        roles = Role._base_manager.filter(organization_id=organization.pk)

        for role in roles:
            if role.name == "Manager":
                additions = READ + MANAGE
            elif role.name in {"Accountant", "Auditor"}:
                additions = READ
            else:
                additions = []

            if additions:
                role.permissions = sorted(set(role.permissions or []) | set(additions))
                role.save(update_fields=["permissions"])


def remove_engineering_structure_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    Organization = apps.get_model("organizations", "Organization")
    remove = set(READ + MANAGE)

    for organization in Organization.objects.all().iterator():
        _set_organization_context(schema_editor, organization.pk)
        roles = Role._base_manager.filter(organization_id=organization.pk)

        for role in roles:
            role.permissions = [
                code for code in (role.permissions or []) if code not in remove
            ]
            role.save(update_fields=["permissions"])


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0007_construction_site_diary_permissions"),
        ("construction", "0005_engineering_project_structure"),
    ]

    operations = [
        migrations.RunPython(
            add_engineering_structure_permissions,
            remove_engineering_structure_permissions,
        )
    ]
