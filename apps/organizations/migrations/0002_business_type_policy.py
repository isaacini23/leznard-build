from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
import uuid
import django.utils.timezone


def backfill_registration_timestamp(apps, schema_editor):
    Organization = apps.get_model("organizations", "Organization")
    for organization in Organization.objects.all().iterator():
        organization.business_type_registered_at = organization.created_at
        organization.save(update_fields=["business_type_registered_at"])


class Migration(migrations.Migration):
    dependencies = [
        ("organizations", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="organization",
            name="business_type",
            field=models.CharField(
                choices=[
                    ("construction", "Construction"),
                    ("real_estate", "Real Estate"),
                    ("general_business", "General Business"),
                    ("logistics", "Logistics"),
                    ("accounting_firm", "Accounting Firm"),
                    ("other", "Other"),
                ],
                default="general_business",
                max_length=32,
            ),
        ),
        migrations.AddField(
            model_name="organization",
            name="business_type_registered_at",
            field=models.DateTimeField(null=True, editable=False),
        ),
        migrations.RunPython(
            backfill_registration_timestamp,
            migrations.RunPython.noop,
        ),
        migrations.AlterField(
            model_name="organization",
            name="business_type_registered_at",
            field=models.DateTimeField(default=django.utils.timezone.now, editable=False),
        ),
        migrations.CreateModel(
            name="BusinessTypeChange",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("previous_business_type", models.CharField(max_length=32, choices=[
                    ("construction", "Construction"), ("real_estate", "Real Estate"),
                    ("general_business", "General Business"), ("logistics", "Logistics"),
                    ("accounting_firm", "Accounting Firm"), ("other", "Other"),
                ])),
                ("new_business_type", models.CharField(max_length=32, choices=[
                    ("construction", "Construction"), ("real_estate", "Real Estate"),
                    ("general_business", "General Business"), ("logistics", "Logistics"),
                    ("accounting_firm", "Accounting Firm"), ("other", "Other"),
                ])),
                ("source", models.CharField(max_length=20, choices=[
                    ("owner", "Company owner"), ("platform_admin", "Platform administrator")
                ])),
                ("reason", models.CharField(max_length=500, blank=True)),
                ("changed_by", models.ForeignKey(
                    blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL,
                    related_name="business_type_changes", to=settings.AUTH_USER_MODEL
                )),
                ("organization", models.ForeignKey(
                    on_delete=django.db.models.deletion.PROTECT,
                    related_name="+", editable=False, to="organizations.organization"
                )),
            ],
            options={"ordering": ("-created_at",)},
        ),
    ]
