from django.db import migrations


INVENTORY_READ = [
    "inventory.category.view", "inventory.item.view", "inventory.unit.view",
    "inventory.unit_conversion.view", "inventory.store.view",
    "inventory.store_location.view", "inventory.store_access.view",
]
INVENTORY_MANAGE = [
    "inventory.category.manage", "inventory.item.manage", "inventory.unit.manage",
    "inventory.unit_conversion.manage", "inventory.store.manage",
    "inventory.store_location.manage", "inventory.store_access.manage",
]


def _set_organization_context(schema_editor, organization_id):
    # Migrations do not run inside tenant middleware. Set the transaction-local
    # tenant so FORCE ROW LEVEL SECURITY permits only this organization's rows.
    if schema_editor.connection.vendor == "postgresql":
        with schema_editor.connection.cursor() as cursor:
            cursor.execute(
                "SELECT set_config('app.current_org', %s, true)",
                [str(organization_id)],
            )


def add_inventory_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    Organization = apps.get_model("organizations", "Organization")

    for organization in Organization.objects.all().iterator():
        _set_organization_context(schema_editor, organization.pk)
        roles = Role._base_manager.filter(organization_id=organization.pk)

        for role in roles:
            if role.name == "Manager":
                additions = INVENTORY_READ + INVENTORY_MANAGE
            elif role.name in {"Accountant", "Auditor"}:
                additions = INVENTORY_READ
            else:
                additions = []

            if additions:
                role.permissions = sorted(
                    set(role.permissions or []) | set(additions)
                )
                role.save(update_fields=["permissions"])


def remove_inventory_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    Organization = apps.get_model("organizations", "Organization")
    remove = set(INVENTORY_READ + INVENTORY_MANAGE)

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
    ]

    operations = [
        migrations.RunPython(
            add_inventory_permissions,
            remove_inventory_permissions,
        )
    ]
