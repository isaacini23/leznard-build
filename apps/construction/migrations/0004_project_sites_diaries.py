# Generated for construction project sites and daily diaries.
import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("construction", "0003_boq_and_client_retention"),
        ("organizations", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="ProjectSite",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("site_code", models.CharField(max_length=30)),
                ("name", models.CharField(max_length=200)),
                ("address", models.CharField(blank=True, max_length=300)),
                ("location_description", models.TextField(blank=True)),
                ("site_type", models.CharField(choices=[("building", "Building"), ("road", "Road"), ("bridge", "Bridge"), ("drainage", "Drainage"), ("infrastructure", "Infrastructure"), ("other", "Other")], default="other", max_length=20)),
                ("start_date", models.DateField(blank=True, null=True)),
                ("expected_completion_date", models.DateField(blank=True, null=True)),
                ("status", models.CharField(choices=[("active", "Active"), ("completed", "Completed")], default="active", max_length=12)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("project", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="sites", to="construction.project")),
                ("site_manager", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="managed_project_sites", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["project__code", "site_code"]},
        ),
        migrations.AddConstraint(
            model_name="projectsite",
            constraint=models.UniqueConstraint(fields=("organization", "project", "site_code"), name="construction_site_code_per_project"),
        ),
        migrations.CreateModel(
            name="DailySiteReport",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("report_date", models.DateField()),
                ("weather", models.CharField(blank=True, max_length=100)),
                ("working_conditions", models.TextField(blank=True)),
                ("workers_on_site", models.PositiveIntegerField(default=0)),
                ("work_activities", models.TextField(blank=True)),
                ("work_progress", models.TextField(blank=True)),
                ("quantities_completed", models.JSONField(blank=True, default=list)),
                ("materials_received", models.JSONField(blank=True, default=list)),
                ("materials_used", models.JSONField(blank=True, default=list)),
                ("equipment_present", models.JSONField(blank=True, default=list)),
                ("delays_and_reasons", models.TextField(blank=True)),
                ("site_instructions", models.TextField(blank=True)),
                ("safety_observations", models.TextField(blank=True)),
                ("safety_incidents", models.TextField(blank=True, help_text="Record-only notes; this is not an incident-management workflow.")),
                ("general_remarks", models.TextField(blank=True)),
                ("status", models.CharField(choices=[("draft", "Draft"), ("submitted", "Submitted"), ("approved", "Approved")], default="draft", max_length=12)),
                ("submitted_at", models.DateTimeField(blank=True, null=True)),
                ("approved_at", models.DateTimeField(blank=True, null=True)),
                ("approved_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="approved_site_reports", to=settings.AUTH_USER_MODEL)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("prepared_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="prepared_site_reports", to=settings.AUTH_USER_MODEL)),
                ("site", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="daily_reports", to="construction.projectsite")),
                ("submitted_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="submitted_site_reports", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["-report_date", "site__site_code"]},
        ),
        migrations.AddConstraint(
            model_name="dailysitereport",
            constraint=models.UniqueConstraint(fields=("site", "report_date"), name="one_daily_report_per_site_date"),
        ),
        migrations.CreateModel(
            name="SiteDiaryEntry",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("entry_type", models.CharField(choices=[("work_performed", "Work performed"), ("delay", "Delay"), ("instruction", "Instruction"), ("safety_observation", "Safety observation"), ("visitor_inspection", "Visitor or inspection"), ("other", "Other")], max_length=24)),
                ("description", models.TextField()),
                ("entry_time", models.TimeField(blank=True, null=True)),
                ("notes", models.TextField(blank=True)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("report", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="entries", to="construction.dailysitereport")),
                ("responsible_person", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="responsible_site_diary_entries", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["entry_time", "created_at"]},
        ),
        migrations.CreateModel(
            name="SiteDiaryCorrection",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("reason", models.TextField()),
                ("proposed_changes", models.JSONField()),
                ("status", models.CharField(choices=[("pending", "Pending"), ("applied", "Applied"), ("rejected", "Rejected")], default="pending", max_length=12)),
                ("requested_at", models.DateTimeField(auto_now_add=True)),
                ("decided_at", models.DateTimeField(blank=True, null=True)),
                ("before_snapshot", models.JSONField(blank=True, default=dict)),
                ("after_snapshot", models.JSONField(blank=True, default=dict)),
                ("decided_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="decided_site_diary_corrections", to=settings.AUTH_USER_MODEL)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("report", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="corrections", to="construction.dailysitereport")),
                ("requested_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="requested_site_diary_corrections", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["-requested_at"]},
        ),
        migrations.AddConstraint(
            model_name="sitediarycorrection",
            constraint=models.UniqueConstraint(condition=models.Q(("status", "pending")), fields=("report",), name="one_pending_diary_correction"),
        ),
    ]
