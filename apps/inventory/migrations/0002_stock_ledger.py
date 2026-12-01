import django.db.models.deletion
import uuid
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("inventory", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="StockMovement",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("movement_type", models.CharField(choices=[("receipt", "Receipt"), ("issue", "Issue"), ("transfer", "Transfer"), ("adjustment", "Adjustment")], max_length=16)),
                ("reference", models.CharField(blank=True, max_length=100)),
                ("idempotency_key", models.CharField(max_length=100)),
                ("movement_date", models.DateField()),
                ("reason", models.CharField(blank=True, max_length=300)),
                ("notes", models.TextField(blank=True)),
                ("status", models.CharField(choices=[("draft", "Draft"), ("posted", "Posted"), ("void", "Void")], default="draft", max_length=10)),
                ("posted_at", models.DateTimeField(blank=True, null=True)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("created_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="inventory_movements_created", to=settings.AUTH_USER_MODEL)),
                ("posted_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="inventory_movements_posted", to=settings.AUTH_USER_MODEL)),
            ],
            options={"ordering": ["-movement_date", "-created_at"]},
        ),
        migrations.CreateModel(
            name="StockMovementLine",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("quantity", models.DecimalField(decimal_places=6, max_digits=20)),
                ("adjustment_direction", models.CharField(blank=True, choices=[("increase", "Increase"), ("decrease", "Decrease")], max_length=8)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("from_location", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="outgoing_stock_lines", to="inventory.storelocation")),
                ("from_store", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="outgoing_stock_lines", to="inventory.store")),
                ("item", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="stock_movement_lines", to="inventory.inventoryitem")),
                ("movement", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="lines", to="inventory.stockmovement")),
                ("to_location", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="incoming_stock_lines", to="inventory.storelocation")),
                ("to_store", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="incoming_stock_lines", to="inventory.store")),
            ],
            options={"ordering": ["created_at"]},
        ),
        migrations.CreateModel(
            name="StockLedgerEntry",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("quantity_delta", models.DecimalField(decimal_places=6, max_digits=20)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("item", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="ledger_entries", to="inventory.inventoryitem")),
                ("location", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="ledger_entries", to="inventory.storelocation")),
                ("movement_line", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="ledger_entries", to="inventory.stockmovementline")),
                ("store", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="ledger_entries", to="inventory.store")),
            ],
            options={"ordering": ["created_at", "id"]},
        ),
        migrations.CreateModel(
            name="StockReservation",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("quantity", models.DecimalField(decimal_places=6, max_digits=20)),
                ("reference", models.CharField(max_length=100)),
                ("status", models.CharField(choices=[("active", "Active"), ("released", "Released"), ("fulfilled", "Fulfilled"), ("cancelled", "Cancelled")], default="active", max_length=12)),
                ("released_at", models.DateTimeField(blank=True, null=True)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("item", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="reservations", to="inventory.inventoryitem")),
                ("reserved_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="inventory_reservations", to=settings.AUTH_USER_MODEL)),
                ("store", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="reservations", to="inventory.store")),
            ],
            options={"ordering": ["-created_at"]},
        ),
        migrations.AddConstraint(model_name="stockmovement", constraint=models.UniqueConstraint(fields=("organization", "idempotency_key"), name="inv_movement_idempotency_uniq")),
        migrations.AddConstraint(model_name="stockmovementline", constraint=models.CheckConstraint(condition=models.Q(("quantity__gt", 0)), name="inv_movement_line_qty_gt0")),
        migrations.AddConstraint(model_name="stockledgerentry", constraint=models.UniqueConstraint(fields=("movement_line", "store"), name="inv_ledger_line_store_uniq")),
        migrations.AddConstraint(model_name="stockledgerentry", constraint=models.CheckConstraint(condition=models.Q(("quantity_delta__gt", 0)) | models.Q(("quantity_delta__lt", 0)), name="inv_ledger_delta_nonzero")),
        migrations.AddIndex(model_name="stockledgerentry", index=models.Index(fields=["organization", "item", "store"], name="inv_ledger_item_store_idx")),
        migrations.AddIndex(model_name="stockreservation", index=models.Index(fields=["organization", "item", "store", "status"], name="inv_reservation_lookup_idx")),
    ]
