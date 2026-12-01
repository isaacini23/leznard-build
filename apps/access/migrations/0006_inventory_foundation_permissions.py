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


def add_inventory_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    for role in Role.objects.all():
        if role.name == "Manager":
            additions = INVENTORY_READ + INVENTORY_MANAGE
        elif role.name in {"Accountant", "Auditor"}:
            additions = INVENTORY_READ
        else:
            additions = []
        if additions:
            role.permissions = sorted(set(role.permissions or []) | set(additions))
            role.save(update_fields=["permissions"])


def remove_inventory_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    remove = set(INVENTORY_READ + INVENTORY_MANAGE)
    for role in Role.objects.all():
        role.permissions = [code for code in (role.permissions or []) if code not in remove]
        role.save(update_fields=["permissions"])


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0005_accounting_ledger_permissions"),
        ("inventory", "0001_initial"),
    ]
    operations = [migrations.RunPython(add_inventory_permissions, remove_inventory_permissions)]
