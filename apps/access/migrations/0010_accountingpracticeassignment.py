import uuid
import django.contrib.postgres.fields
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0009_backfill_inventory_permissions_with_tenant_context"),
        ("organizations", "0002_business_type_policy"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="AccountingPracticeAssignment",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("permissions", django.contrib.postgres.fields.ArrayField(base_field=models.CharField(max_length=100), blank=True, default=list, size=None)),
                ("status", models.CharField(choices=[("active", "Active"), ("revoked", "Revoked")], default="active", max_length=10)),
                ("revoked_at", models.DateTimeField(blank=True, null=True)),
                ("client_organization", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="accounting_practice_assignments", to="organizations.organization")),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("staff", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="accounting_practice_assignments", to=settings.AUTH_USER_MODEL)),
                ("assigned_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="accounting_practice_assignments_created", to=settings.AUTH_USER_MODEL)),
                ("revoked_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="accounting_practice_assignments_revoked", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "indexes": [
                    models.Index(fields=["organization", "client_organization", "status"], name="practice_assign_client_idx"),
                    models.Index(fields=["organization", "staff", "status"], name="practice_assign_staff_idx"),
                ],
                "constraints": [
                    models.UniqueConstraint(fields=("organization", "client_organization", "staff"), name="one_practice_assignment_per_client_staff"),
                ],
            },
        ),
    ]
