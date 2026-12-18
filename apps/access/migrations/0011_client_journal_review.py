import uuid

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("access", "0010_client_staff_assignment"),
        ("organizations", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="ClientJournalReview",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("journal_entry_id", models.UUIDField()),
                ("status", models.CharField(
                    choices=[("pending", "Pending"), ("approved", "Approved"), ("rejected", "Rejected")],
                    default="pending", max_length=10,
                )),
                ("decision_comment", models.TextField(blank=True)),
                ("decided_at", models.DateTimeField(blank=True, null=True)),
                ("client_organization", models.ForeignKey(
                    on_delete=django.db.models.deletion.PROTECT,
                    related_name="accounting_journal_reviews",
                    to="organizations.organization",
                )),
                ("assigned_to", models.ForeignKey(
                    on_delete=django.db.models.deletion.PROTECT,
                    related_name="accounting_journal_reviews_assigned",
                    to=settings.AUTH_USER_MODEL,
                )),
                ("requested_by", models.ForeignKey(
                    on_delete=django.db.models.deletion.PROTECT,
                    related_name="accounting_journal_reviews_requested",
                    to=settings.AUTH_USER_MODEL,
                )),
                ("decided_by", models.ForeignKey(
                    blank=True, null=True,
                    on_delete=django.db.models.deletion.SET_NULL,
                    related_name="accounting_journal_reviews_decided",
                    to=settings.AUTH_USER_MODEL,
                )),
                ("organization", models.ForeignKey(
                    editable=False, on_delete=django.db.models.deletion.PROTECT,
                    related_name="+", to="organizations.organization",
                )),
            ],
            options={
                "ordering": ["status", "-created_at"],
                "indexes": [
                    models.Index(fields=["organization", "assigned_to", "status"], name="client_review_assignee_idx"),
                ],
                "constraints": [
                    models.UniqueConstraint(
                        fields=("organization", "client_organization", "journal_entry_id"),
                        name="one_firm_review_per_client_journal",
                    ),
                ],
            },
        ),
        migrations.CreateModel(
            name="ClientJournalReviewEvent",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("event_type", models.CharField(
                    choices=[
                        ("requested", "Review requested"), ("approved", "Approved"),
                        ("rejected", "Rejected"), ("commented", "Comment added"),
                    ],
                    max_length=12,
                )),
                ("comment", models.TextField(blank=True)),
                ("actor", models.ForeignKey(
                    on_delete=django.db.models.deletion.PROTECT,
                    related_name="accounting_journal_review_events",
                    to=settings.AUTH_USER_MODEL,
                )),
                ("organization", models.ForeignKey(
                    editable=False, on_delete=django.db.models.deletion.PROTECT,
                    related_name="+", to="organizations.organization",
                )),
                ("review", models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    related_name="events",
                    to="access.clientjournalreview",
                )),
            ],
            options={"ordering": ["created_at", "id"]},
        ),
    ]
