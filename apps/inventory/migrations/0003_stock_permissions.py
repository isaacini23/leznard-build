from django.db import migrations


MANAGER = [
    "inventory.stock.view",
    "inventory.stock.movement.manage",
    "inventory.stock.reservation.manage",
]
READ_ONLY = ["inventory.stock.view"]


def add_stock_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    for role in Role.objects.filter(name="Manager"):
        role.permissions = sorted(set(role.permissions or []) | set(MANAGER))
        role.save(update_fields=["permissions"])
    for role in Role.objects.filter(name__in=["Accountant", "Auditor"]):
        role.permissions = sorted(set(role.permissions or []) | set(READ_ONLY))
        role.save(update_fields=["permissions"])


class Migration(migrations.Migration):
    dependencies = [
        ("inventory", "0002_stock_ledger"),
        ("access", "0001_initial"),
    ]

    operations = [migrations.RunPython(add_stock_permissions, migrations.RunPython.noop)]
