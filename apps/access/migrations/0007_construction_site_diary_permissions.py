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


def add_site_diary_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    Organization = apps.get_model("organizations", "Organization")

    for role in Role.objects.filter(name="Manager"):
        role.permissions = sorted(set(role.permissions or []) | set(SITE_READ_ALL + SITE_MANAGE))
        role.save(update_fields=["permissions"])

    for role in Role.objects.filter(name__in=["Accountant", "Auditor"]):
        role.permissions = sorted(set(role.permissions or []) | set(SITE_READ_ALL))
        role.save(update_fields=["permissions"])

    for organization in Organization.objects.all():
        role, created = Role.objects.get_or_create(
            organization_id=organization.pk,
            name="Site Manager",
            defaults={
                "description": "Assigned-site access: prepares and submits site diaries without accounting permissions",
                "permissions": SITE_MANAGER,
            },
        )
        if not created:
            role.permissions = sorted(set(role.permissions or []) | set(SITE_MANAGER))
            role.save(update_fields=["permissions"])


def remove_site_diary_permissions(apps, schema_editor):
    Role = apps.get_model("access", "Role")
    remove = set(SITE_READ_ALL + SITE_MANAGE + SITE_MANAGER)
    for role in Role.objects.all():
        role.permissions = [code for code in (role.permissions or []) if code not in remove]
        role.save(update_fields=["permissions"])
    Role.objects.filter(name="Site Manager").delete()


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0006_inventory_foundation_permissions"),
        ("construction", "0004_project_sites_diaries"),
    ]

    operations = [migrations.RunPython(add_site_diary_permissions, remove_site_diary_permissions)]
