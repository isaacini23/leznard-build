import uuid
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("payments", "0002_payment_role_permissions"),
        ("accounting", "0006_journal_entry_closing_period_end"),
        ("organizations", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="BankAccount",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("name", models.CharField(max_length=120)),
                ("kind", models.CharField(choices=[("bank", "Bank"), ("cash", "Cash")], default="bank", max_length=8)),
                ("bank_name", models.CharField(blank=True, max_length=120)),
                ("account_name", models.CharField(blank=True, max_length=120)),
                ("account_number", models.CharField(blank=True, max_length=80)),
                ("currency", models.CharField(max_length=3)),
                ("is_active", models.BooleanField(default=True)),
                ("ledger_account", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="bank_facilities", to="accounting.account")),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
            ],
            options={"ordering": ["name"]},
        ),
        migrations.AddConstraint(
            model_name="bankaccount",
            constraint=models.UniqueConstraint(fields=("organization", "name"), name="unique_bank_facility_name"),
        ),
        migrations.AddConstraint(
            model_name="bankaccount",
            constraint=models.UniqueConstraint(condition=~models.Q(("account_number", "")), fields=("organization", "account_number"), name="unique_bank_account_number_per_org"),
        ),
        migrations.CreateModel(
            name="BankStatementImport",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("filename", models.CharField(max_length=255)),
                ("status", models.CharField(choices=[("previewed", "Previewed"), ("imported", "Imported"), ("partial", "Imported with rejected rows")], default="imported", max_length=16)),
                ("total_rows", models.PositiveIntegerField(default=0)),
                ("imported_rows", models.PositiveIntegerField(default=0)),
                ("rejected_rows", models.PositiveIntegerField(default=0)),
                ("bank_account", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="imports", to="payments.bankaccount")),
                ("imported_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
            ],
            options={"ordering": ["-created_at"]},
        ),
        migrations.CreateModel(
            name="BankTransaction",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("transaction_date", models.DateField()),
                ("description", models.CharField(blank=True, max_length=255)),
                ("reference", models.CharField(blank=True, max_length=120)),
                ("external_id", models.CharField(blank=True, max_length=160)),
                ("amount", models.DecimalField(decimal_places=4, max_digits=20)),
                ("status", models.CharField(choices=[("unmatched", "Unmatched"), ("matched", "Matched"), ("reconciled", "Reconciled"), ("ignored", "Ignored")], default="unmatched", max_length=12)),
                ("bank_account", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="transactions", to="payments.bankaccount")),
                ("matched_journal_line", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="bank_matches", to="accounting.journalline")),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
                ("statement_import", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name="transactions", to="payments.bankstatementimport")),
            ],
            options={"ordering": ["transaction_date", "created_at"]},
        ),
        migrations.AddConstraint(
            model_name="banktransaction",
            constraint=models.CheckConstraint(condition=~models.Q(("amount", 0)), name="bank_transaction_nonzero_amount"),
        ),
        migrations.AddConstraint(
            model_name="banktransaction",
            constraint=models.UniqueConstraint(condition=~models.Q(("external_id", "")), fields=("organization", "bank_account", "external_id"), name="unique_bank_external_transaction"),
        ),
        migrations.AddIndex(
            model_name="banktransaction",
            index=models.Index(fields=["organization", "bank_account", "transaction_date"], name="bank_tx_org_date_idx"),
        ),
        migrations.CreateModel(
            name="BankReconciliation",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("start_date", models.DateField()),
                ("end_date", models.DateField()),
                ("statement_closing_balance", models.DecimalField(decimal_places=4, max_digits=20)),
                ("status", models.CharField(choices=[("draft", "Draft"), ("completed", "Completed")], default="draft", max_length=10)),
                ("completed_at", models.DateTimeField(blank=True, null=True)),
                ("bank_account", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="reconciliations", to="payments.bankaccount")),
                ("completed_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="+", to=settings.AUTH_USER_MODEL)),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
            ],
            options={"ordering": ["-end_date"]},
        ),
        migrations.AddConstraint(
            model_name="bankreconciliation",
            constraint=models.CheckConstraint(condition=models.Q(("end_date__gte", models.F("start_date"))), name="bank_recon_valid_period"),
        ),
        migrations.AddConstraint(
            model_name="bankreconciliation",
            constraint=models.UniqueConstraint(fields=("organization", "bank_account", "end_date"), name="unique_bank_recon_end_date"),
        ),
        migrations.CreateModel(
            name="BankReconciliationItem",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("reconciliation", models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name="items", to="payments.bankreconciliation")),
                ("transaction", models.OneToOneField(on_delete=django.db.models.deletion.PROTECT, related_name="reconciliation_item", to="payments.banktransaction")),
                ("organization", models.ForeignKey(editable=False, on_delete=django.db.models.deletion.PROTECT, related_name="+", to="organizations.organization")),
            ],
            options={"ordering": ["created_at"]},
        ),
    ]
