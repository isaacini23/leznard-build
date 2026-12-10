# Generated for the private maintenance management audit trail.
import uuid

from django.conf import settings
import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("properties", "0011_tenant_space"),
        ("organizations", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="MaintenanceRequestActivity",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("event_type", models.CharField(
                    choices=[
                        ("note", "Internal note"),
                        ("status", "Status changed"),
                        ("priority", "Priority changed"),
                        ("assignment", "Assignment changed"),
                        ("update", "Request updated"),
                    ],
                    max_length=16,
                )),
                ("summary", models.CharField(blank=True, max_length=300)),
                ("note", models.TextField(blank=True)),
                ("from_status", models.CharField(
                    blank=True,
                    choices=[("open", "Open"), ("in_progress", "In progress"), ("completed", "Completed"), ("cancelled", "Cancelled")],
                    max_length=12,
                )),
                ("to_status", models.CharField(
                    blank=True,
                    choices=[("open", "Open"), ("in_progress", "In progress"), ("completed", "Completed"), ("cancelled", "Cancelled")],
                    max_length=12,
                )),
                ("from_priority", models.CharField(
                    blank=True,
                    choices=[("low", "Low"), ("normal", "Normal"), ("high", "High"), ("urgent", "Urgent")],
                    max_length=10,
                )),
                ("to_priority", models.CharField(
                    blank=True,
                    choices=[("low", "Low"), ("normal", "Normal"), ("high", "High"), ("urgent", "Urgent")],
                    max_length=10,
                )),
                ("created_by", models.ForeignKey(
                    blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL,
                    related_name="property_maintenance_activities", to=settings.AUTH_USER_MODEL,
                )),
                ("organization", models.ForeignKey(
                    editable=False, on_delete=django.db.models.deletion.PROTECT,
                    related_name="+", to="organizations.organization",
                )),
                ("request", models.ForeignKey(
                    on_delete=django.db.models.deletion.PROTECT,
                    related_name="activities", to="properties.maintenancerequest",
                )),
            ],
            options={
                "ordering": ["created_at", "id"],
                "indexes": [
                    models.Index(fields=["organization", "request", "created_at"], name="maint_activity_req_idx"),
                ],
            },
        ),
    ]
