from django.db import migrations


READ = ["construction.engineering.structure.view"]
MANAGE = ["construction.engineering.structure.manage"]


def add_engineering_structure_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    for role in Role.objects.all():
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
    remove = set(READ + MANAGE)
    for role in Role.objects.all():
        role.permissions = [code for code in (role.permissions or []) if code not in remove]
        role.save(update_fields=["permissions"])


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0007_construction_site_diary_permissions"),
        ("construction", "0005_engineering_project_structure"),
    ]
    operations = [
        migrations.RunPython(add_engineering_structure_permissions, remove_engineering_structure_permissions),
    ]
