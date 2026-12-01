import django.db.models.deletion
import uuid
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("inventory", "0003_stock_permissions"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="StockCount",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("reference", models.CharField(max_length=100)),
                ("count_date", models.DateField()),
                ("status", models.CharField(choices=[("draft", "Draft"), ("posted", "Posted")], default="draft", max_length=10)),
                ("posted_at", models.DateTimeField(blank=True, null=True)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("created_by", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="inventory_counts_created", to=settings.AUTH_USER_MODEL)),
                ("posted_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="inventory_counts_posted", to=settings.AUTH_USER_MODEL)),
                ("store", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="stock_counts", to="inventory.store")),
                ("adjustment_movement", models.OneToOneField(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="stock_count", to="inventory.stockmovement")),
            ],
            options={"ordering": ["-count_date", "-created_at"]},
        ),
        migrations.CreateModel(
            name="StockCountLine",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("system_quantity", models.DecimalField(decimal_places=6, max_digits=20)),
                ("counted_quantity", models.DecimalField(decimal_places=6, max_digits=20)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("item", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="stock_count_lines", to="inventory.inventoryitem")),
                ("stock_count", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="lines", to="inventory.stockcount")),
            ],
        ),
        migrations.AddConstraint(model_name="stockcount", constraint=models.UniqueConstraint(fields=("organization", "reference"), name="inv_stock_count_ref_uniq")),
        migrations.AddConstraint(model_name="stockcountline", constraint=models.UniqueConstraint(fields=("stock_count", "item"), name="inv_stock_count_item_uniq")),
        migrations.AddConstraint(model_name="stockcountline", constraint=models.CheckConstraint(condition=models.Q(("system_quantity__gte", 0)), name="inv_stock_count_system_nonneg")),
        migrations.AddConstraint(model_name="stockcountline", constraint=models.CheckConstraint(condition=models.Q(("counted_quantity__gte", 0)), name="inv_stock_count_counted_nonneg")),
    ]
