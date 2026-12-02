# Generated for project-site material requests, fulfilments and returns.
import uuid

import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("construction", "0005_engineering_project_structure"),
        ("inventory", "0004_stock_counts"),
        ("organizations", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="ProjectSiteStore",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("is_default", models.BooleanField(default=False)),
                ("is_active", models.BooleanField(default=True)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("site", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="store_assignments", to="construction.projectsite")),
                ("store", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="project_site_assignment", to="inventory.store")),
            ],
            options={"ordering": ["site__site_code", "store__code"]},
        ),
        migrations.AddConstraint(
            model_name="projectsitestore",
            constraint=models.UniqueConstraint(fields=("site", "store"), name="construction_site_store_uniq"),
        ),
        migrations.AddConstraint(
            model_name="projectsitestore",
            constraint=models.UniqueConstraint(condition=models.Q(("is_default", True), ("is_active", True)), fields=("site",), name="construction_site_one_default_store"),
        ),
        migrations.CreateModel(
            name="SiteMaterialRequest",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("request_number", models.CharField(max_length=50)),
                ("request_date", models.DateField(default=django.utils.timezone.localdate)),
                ("required_date", models.DateField(blank=True, null=True)),
                ("status", models.CharField(choices=[("draft", "Draft"), ("submitted", "Submitted"), ("approved", "Approved"), ("partially_fulfilled", "Partially fulfilled"), ("fulfilled", "Fulfilled"), ("rejected", "Rejected"), ("cancelled", "Cancelled")], default="draft", max_length=24)),
                ("submitted_at", models.DateTimeField(blank=True, null=True)),
                ("approved_at", models.DateTimeField(blank=True, null=True)),
                ("rejected_at", models.DateTimeField(blank=True, null=True)),
                ("decision_notes", models.TextField(blank=True)),
                ("notes", models.TextField(blank=True)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("approved_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="site_material_requests_approved", to=settings.AUTH_USER_MODEL)),
                ("rejected_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="site_material_requests_rejected", to=settings.AUTH_USER_MODEL)),
                ("requested_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="site_material_requests_created", to=settings.AUTH_USER_MODEL)),
                ("site", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="material_requests", to="construction.projectsite")),
                ("store", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="site_material_requests", to="inventory.store")),
                ("submitted_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="site_material_requests_submitted", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["-request_date", "-created_at"]},
        ),
        migrations.AddConstraint(
            model_name="sitematerialrequest",
            constraint=models.UniqueConstraint(fields=("organization", "request_number"), name="construction_material_request_no_uniq"),
        ),
        migrations.AddIndex(
            model_name="sitematerialrequest",
            index=models.Index(fields=["organization", "status", "request_date"], name="constr_mat_req_status_idx"),
        ),
        migrations.CreateModel(
            name="SiteMaterialRequestLine",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("requested_quantity", models.DecimalField(decimal_places=6, max_digits=20)),
                ("approved_quantity", models.DecimalField(blank=True, decimal_places=6, max_digits=20, null=True)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("boq_item", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="material_request_lines", to="construction.billitem")),
                ("item", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="site_material_request_lines", to="inventory.inventoryitem")),
                ("request", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="lines", to="construction.sitematerialrequest")),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.AddConstraint(
            model_name="sitematerialrequestline",
            constraint=models.CheckConstraint(condition=models.Q(("requested_quantity__gt", 0)), name="construction_material_req_qty_gt0"),
        ),
        migrations.AddConstraint(
            model_name="sitematerialrequestline",
            constraint=models.CheckConstraint(condition=models.Q(("approved_quantity__isnull", True), models.Q(("approved_quantity__gte", 0), ("approved_quantity__lte", models.F("requested_quantity"))), _connector="OR"), name="construction_material_approved_qty_valid"),
        ),
        migrations.CreateModel(
            name="SiteMaterialFulfilment",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("idempotency_key", models.CharField(max_length=80)),
                ("reference", models.CharField(blank=True, max_length=100)),
                ("fulfilled_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("fulfilled_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="site_material_fulfilments", to=settings.AUTH_USER_MODEL)),
                ("request", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="fulfilments", to="construction.sitematerialrequest")),
                ("stock_movement", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="site_material_fulfilment", to="inventory.stockmovement")),
            ],
            options={"ordering": ["-fulfilled_at"]},
        ),
        migrations.AddConstraint(
            model_name="sitematerialfulfilment",
            constraint=models.UniqueConstraint(fields=("organization", "idempotency_key"), name="construction_material_fulfil_idem_uniq"),
        ),
        migrations.CreateModel(
            name="SiteMaterialFulfilmentLine",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("quantity", models.DecimalField(decimal_places=6, max_digits=20)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("fulfilment", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="lines", to="construction.sitematerialfulfilment")),
                ("request_line", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="fulfilments", to="construction.sitematerialrequestline")),
                ("stock_movement_line", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="site_material_fulfilment_line", to="inventory.stockmovementline")),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.AddConstraint(
            model_name="sitematerialfulfilmentline",
            constraint=models.CheckConstraint(condition=models.Q(("quantity__gt", 0)), name="construction_material_fulfil_qty_gt0"),
        ),
        migrations.AddConstraint(
            model_name="sitematerialfulfilmentline",
            constraint=models.UniqueConstraint(fields=("fulfilment", "request_line"), name="construction_material_fulfil_line_uniq"),
        ),
        migrations.CreateModel(
            name="SiteMaterialReturn",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("idempotency_key", models.CharField(max_length=80)),
                ("reference", models.CharField(blank=True, max_length=100)),
                ("returned_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("request", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="returns", to="construction.sitematerialrequest")),
                ("returned_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="site_material_returns", to=settings.AUTH_USER_MODEL)),
                ("stock_movement", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="site_material_return", to="inventory.stockmovement")),
            ],
            options={"ordering": ["-returned_at"]},
        ),
        migrations.AddConstraint(
            model_name="sitematerialreturn",
            constraint=models.UniqueConstraint(fields=("organization", "idempotency_key"), name="construction_material_return_idem_uniq"),
        ),
        migrations.CreateModel(
            name="SiteMaterialReturnLine",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("quantity", models.DecimalField(decimal_places=6, max_digits=20)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("material_return", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="lines", to="construction.sitematerialreturn")),
                ("request_line", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="returns", to="construction.sitematerialrequestline")),
                ("stock_movement_line", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="site_material_return_line", to="inventory.stockmovementline")),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.AddConstraint(
            model_name="sitematerialreturnline",
            constraint=models.CheckConstraint(condition=models.Q(("quantity__gt", 0)), name="construction_material_return_qty_gt0"),
        ),
        migrations.AddConstraint(
            model_name="sitematerialreturnline",
            constraint=models.UniqueConstraint(fields=("material_return", "request_line"), name="construction_material_return_line_uniq"),
        ),
    ]
