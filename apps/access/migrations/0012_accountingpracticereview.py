import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0011_practice_role_permissions"),
        ("organizations", "0002_business_type_policy"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="AccountingPracticeReview",
            fields=[
                ("id", models.UUIDField(default=__import__("uuid").uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("journal_id", models.UUIDField()),
                ("journal_reference", models.CharField(blank=True, max_length=50)),
                ("journal_date", models.DateField()),
                ("journal_description", models.CharField(max_length=255)),
                ("status", models.CharField(choices=[("pending", "Pending"), ("in_review", "In review"), ("approved", "Approved"), ("rejected", "Changes requested")], default="pending", max_length=12)),
                ("review_notes", models.TextField(blank=True)),
                ("reviewed_at", models.DateTimeField(blank=True, null=True)),
                ("assigned_to", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="accounting_practice_reviews_assigned", to=settings.AUTH_USER_MODEL)),
                ("client_organization", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="accounting_practice_reviews", to="organizations.organization")),
                ("created_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="accounting_practice_reviews_created", to=settings.AUTH_USER_MODEL)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("reviewed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="accounting_practice_reviews_decided", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ["status", "-created_at"],
                "indexes": [
                    models.Index(fields=["organization", "status", "created_at"], name="practice_review_status_idx"),
                    models.Index(fields=["organization", "assigned_to", "status"], name="practice_review_assignee_idx"),
                ],
                "constraints": [
                    models.UniqueConstraint(fields=("organization", "client_organization", "journal_id"), name="one_practice_review_per_client_journal"),
                ],
            },
        ),
    ]
