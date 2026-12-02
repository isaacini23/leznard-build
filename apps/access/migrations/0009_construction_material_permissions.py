from django.db import migrations


MANAGER_PERMISSIONS = [
    "construction.site_store.manage",
    "construction.material_request.view",
    "construction.material_request.create",
    "construction.material_request.approve",
    "construction.material_request.fulfil",
    "construction.material_return.create",
]
READ_ONLY = ["construction.material_request.view"]
SITE_MANAGER = [
    "construction.material_request.view",
    "construction.material_request.create",
    "construction.material_return.create",
]
STORE_KEEPER = [
    "inventory.store.view",
    "inventory.stock.view",
    "inventory.stock.movement.manage",
    "construction.material_request.view",
    "construction.material_request.fulfil",
    "construction.material_return.create",
]


def add_material_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    Organization = apps.get_model("organizations", "Organization")

    assignments = {
        "Manager": MANAGER_PERMISSIONS,
        "Accountant": READ_ONLY,
        "Auditor": READ_ONLY,
        "Site Manager": SITE_MANAGER,
    }
    for role_name, permissions in assignments.items():
        for role in Role.objects.filter(name=role_name):
            role.permissions = sorted(set(role.permissions or []) | set(permissions))
            role.save(update_fields=["permissions"])

    for organization in Organization.objects.all():
        role, created = Role.objects.get_or_create(
            organization_id=organization.pk,
            name="Store Keeper",
            defaults={
                "description": "Manages assigned project-site stock issues and material returns without accounting permissions",
                "permissions": STORE_KEEPER,
            },
        )
        if not created:
            role.permissions = sorted(set(role.permissions or []) | set(STORE_KEEPER))
            role.save(update_fields=["permissions"])


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0008_engineering_structure_permissions"),
        ("construction", "0006_site_material_requests"),
    ]

    operations = [
        migrations.RunPython(add_material_permissions, migrations.RunPython.noop),
    ]
