from decimal import Decimal

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import models
from django.db.models import Q

from apps.core.models import TenantModel
from apps.core.tenancy import get_current_org_id
from apps.contacts.models import ContactRole


class Payment(TenantModel):
    class Type(models.TextChoices):
        CUSTOMER_RECEIPT = "customer_receipt", "Customer receipt"
        SUPPLIER_PAYMENT = "supplier_payment", "Supplier payment"

    class Method(models.TextChoices):
        CASH = "cash", "Cash"
        BANK_TRANSFER = "bank_transfer", "Bank transfer"
        CARD = "card", "Card"
        CHEQUE = "cheque", "Cheque"
        DIRECT_DEBIT = "direct_debit", "Direct debit"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        POSTED = "posted", "Posted"

    payment_type = models.CharField(max_length=24, choices=Type.choices)
    payment_date = models.DateField()
    contact = models.ForeignKey("contacts.Contact", on_delete=models.PROTECT, related_name="payments")
    account = models.ForeignKey("accounting.Account", on_delete=models.PROTECT, related_name="payments")
    amount = models.DecimalField(max_digits=20, decimal_places=4)
    currency = models.CharField(max_length=3)
    exchange_rate = models.DecimalField(max_digits=24, decimal_places=10, default=1)
    method = models.CharField(max_length=20, choices=Method.choices, default=Method.BANK_TRANSFER)
    reference = models.CharField(max_length=100, blank=True)
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    journal_entry = models.OneToOneField(
        "accounting.JournalEntry", on_delete=models.PROTECT,
        null=True, blank=True, related_name="payment",
    )
    posted_at = models.DateTimeField(null=True, blank=True)
    posted_by = models.ForeignKey(
        "accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+"
    )

    class Meta:
        ordering = ["-payment_date", "-created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="payment_amount_positive"),
        ]
        indexes = [
            models.Index(
                fields=["organization", "payment_type", "payment_date"],
                name="payments_org_type_date_idx",
            ),
        ]

    def __str__(self):
        return self.reference or f"{self.get_payment_type_display()} {self.pk}"

    def clean(self):
        super().clean()
        if self.amount is not None and self.amount <= 0:
            raise ValidationError({"amount": "Payment amount must be greater than zero."})
        if self.currency:
            self.currency = self.currency.upper()
            if len(self.currency) != 3:
                raise ValidationError({"currency": "Use a three-letter currency code."})
        if self.exchange_rate is None or self.exchange_rate <= 0:
            raise ValidationError({"exchange_rate": "Exchange rate must be greater than zero."})
        if self.organization_id and self.currency == self.organization.base_currency.upper() and self.exchange_rate != 1:
            raise ValidationError({"exchange_rate": "Exchange rate must be 1 for the company's base currency."})
        if self.contact_id and self.organization_id:
            if self.contact.organization_id != self.organization_id:
                raise ValidationError({"contact": "Contact must belong to this organization."})
            required_roles = (
                (ContactRole.Role.CUSTOMER, ContactRole.Role.TENANT)
                if self.payment_type == self.Type.CUSTOMER_RECEIPT
                else (ContactRole.Role.SUPPLIER,)
            )
            if not ContactRole.unscoped.filter(
                organization_id=self.organization_id,
                contact_id=self.contact_id,
                role__in=required_roles,
            ).exists():
                role_names = "Customer or Tenant" if self.payment_type == self.Type.CUSTOMER_RECEIPT else "Supplier"
                raise ValidationError({"contact": f"Contact must have the {role_names} role."})
            if not self.contact.is_active:
                raise ValidationError({"contact": "Inactive contacts cannot receive payments."})
        if self.account_id and self.organization_id:
            if self.account.organization_id != self.organization_id:
                raise ValidationError({"account": "Payment account must belong to this organization."})
            if (
                self.account.category != self.account.Category.ASSET
                or self.account.account_type not in (
                    self.account.AccountType.CASH, self.account.AccountType.BANK
                )
                or not self.account.is_active
            ):
                raise ValidationError({"account": "Choose an active cash or bank account."})

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        if self.organization_id is None:
            raise PermissionDenied("No active organization; refusing to save a payment.")
        if self.pk and not self._state.adding:
            existing = type(self).unscoped.get(pk=self.pk)
            if existing.status != self.Status.DRAFT:
                raise ValidationError("Posted payments cannot be edited.")
        self.full_clean()
        super().save(*args, **kwargs)

    @property
    def allocated_amount(self):
        return sum((row.amount for row in self.allocations.all()), Decimal("0"))

    @property
    def unallocated_amount(self):
        return self.amount - self.allocated_amount


class PaymentAllocation(TenantModel):
    payment = models.ForeignKey(Payment, on_delete=models.PROTECT, related_name="allocations")
    sales_invoice = models.ForeignKey(
        "sales.SalesInvoice", on_delete=models.PROTECT, null=True, blank=True,
        related_name="payment_allocations",
    )
    purchase_bill = models.ForeignKey(
        "sales.PurchaseBill", on_delete=models.PROTECT, null=True, blank=True,
        related_name="payment_allocations",
    )
    amount = models.DecimalField(max_digits=20, decimal_places=4)

    class Meta:
        ordering = ["created_at", "id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=0), name="payment_allocation_amount_positive"
            ),
            models.CheckConstraint(
                condition=(
                    Q(sales_invoice__isnull=False, purchase_bill__isnull=True)
                    | Q(sales_invoice__isnull=True, purchase_bill__isnull=False)
                ),
                name="payment_allocation_one_document",
            ),
            models.UniqueConstraint(
                fields=["payment", "sales_invoice"],
                condition=Q(sales_invoice__isnull=False),
                name="unique_payment_invoice_allocation",
            ),
            models.UniqueConstraint(
                fields=["payment", "purchase_bill"],
                condition=Q(purchase_bill__isnull=False),
                name="unique_payment_bill_allocation",
            ),
        ]

    def clean(self):
        super().clean()
        if self.amount is not None and self.amount <= 0:
            raise ValidationError({"amount": "Allocation amount must be greater than zero."})
        if not self.payment_id:
            return
        if self.payment.status != Payment.Status.DRAFT:
            raise ValidationError("Allocations on posted payments cannot be changed.")
        if self.organization_id != self.payment.organization_id:
            raise ValidationError({"payment": "Allocation and payment must belong to the same organization."})
        if bool(self.sales_invoice_id) == bool(self.purchase_bill_id):
            raise ValidationError("Choose exactly one invoice or purchase bill.")
        if self.sales_invoice_id:
            document = self.sales_invoice
            if self.payment.payment_type != Payment.Type.CUSTOMER_RECEIPT:
                raise ValidationError({"sales_invoice": "Customer invoices require a customer receipt."})
            if document.organization_id != self.organization_id:
                raise ValidationError({"sales_invoice": "Invoice must belong to this organization."})
            if document.customer_id != self.payment.contact_id:
                raise ValidationError({"sales_invoice": "Invoice customer must match the payment contact."})
        else:
            document = self.purchase_bill
            if self.payment.payment_type != Payment.Type.SUPPLIER_PAYMENT:
                raise ValidationError({"purchase_bill": "Purchase bills require a supplier payment."})
            if document.organization_id != self.organization_id:
                raise ValidationError({"purchase_bill": "Bill must belong to this organization."})
            if document.supplier_id != self.payment.contact_id:
                raise ValidationError({"purchase_bill": "Bill supplier must match the payment contact."})
        if document.status != document.Status.POSTED:
            raise ValidationError("Payments can only be allocated to posted invoices or bills.")
        if document.currency.upper() != self.payment.currency.upper():
            raise ValidationError({"amount": "Payment and document currencies must match."})
        if document.exchange_rate != self.payment.exchange_rate:
            raise ValidationError({
                "amount": (
                    "The payment exchange rate must match the invoice or bill exchange rate. "
                    "Realized foreign-exchange gain/loss accounting is not yet supported."
                )
            })
        existing = type(self).unscoped.filter(payment_id=self.payment_id)
        if self.pk:
            existing = existing.exclude(pk=self.pk)
        allocated = sum((item.amount for item in existing), Decimal("0"))
        if allocated + self.amount > self.payment.amount:
            raise ValidationError({"amount": "Allocations cannot exceed the payment amount."})

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        if self.organization_id is None:
            raise PermissionDenied("No active organization; refusing to save a payment allocation.")
        self.full_clean()
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.payment.status != Payment.Status.DRAFT:
            raise ValidationError("Allocations on posted payments cannot be deleted.")
        return super().delete(*args, **kwargs)


class BankAccount(TenantModel):
    """A company's named cash/bank facility linked to one ledger account."""

    class Kind(models.TextChoices):
        BANK = "bank", "Bank"
        CASH = "cash", "Cash"

    name = models.CharField(max_length=120)
    kind = models.CharField(max_length=8, choices=Kind.choices, default=Kind.BANK)
    bank_name = models.CharField(max_length=120, blank=True)
    account_name = models.CharField(max_length=120, blank=True)
    account_number = models.CharField(max_length=80, blank=True)
    currency = models.CharField(max_length=3)
    ledger_account = models.ForeignKey(
        "accounting.Account", on_delete=models.PROTECT, related_name="bank_facilities"
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "name"], name="unique_bank_facility_name"),
            models.UniqueConstraint(
                fields=["organization", "account_number"],
                condition=~Q(account_number=""),
                name="unique_bank_account_number_per_org",
            ),
        ]

    def clean(self):
        super().clean()
        self.currency = (self.currency or "").upper()
        if len(self.currency) != 3:
            raise ValidationError({"currency": "Use a three-letter currency code."})
        if self.ledger_account_id and self.organization_id:
            if self.ledger_account.organization_id != self.organization_id:
                raise ValidationError({"ledger_account": "Ledger account must belong to this company."})
            expected = (
                self.ledger_account.AccountType.BANK
                if self.kind == self.Kind.BANK else self.ledger_account.AccountType.CASH
            )
            if self.ledger_account.category != self.ledger_account.Category.ASSET or self.ledger_account.account_type != expected:
                raise ValidationError({"ledger_account": "Choose a matching active cash or bank ledger account."})
            if not self.ledger_account.is_active:
                raise ValidationError({"ledger_account": "The linked ledger account must be active."})

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        if self.organization_id is None:
            raise PermissionDenied("No active organization; refusing to save a bank record.")
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class BankStatementImport(TenantModel):
    class Status(models.TextChoices):
        PREVIEWED = "previewed", "Previewed"
        IMPORTED = "imported", "Imported"
        PARTIAL = "partial", "Imported with rejected rows"

    bank_account = models.ForeignKey(BankAccount, on_delete=models.PROTECT, related_name="imports")
    filename = models.CharField(max_length=255)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.IMPORTED)
    total_rows = models.PositiveIntegerField(default=0)
    imported_rows = models.PositiveIntegerField(default=0)
    rejected_rows = models.PositiveIntegerField(default=0)
    imported_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        ordering = ["-created_at"]


class BankTransaction(TenantModel):
    class Status(models.TextChoices):
        UNMATCHED = "unmatched", "Unmatched"
        MATCHED = "matched", "Matched"
        RECONCILED = "reconciled", "Reconciled"
        IGNORED = "ignored", "Ignored"

    bank_account = models.ForeignKey(BankAccount, on_delete=models.PROTECT, related_name="transactions")
    statement_import = models.ForeignKey(
        BankStatementImport, on_delete=models.PROTECT, null=True, blank=True, related_name="transactions"
    )
    transaction_date = models.DateField()
    description = models.CharField(max_length=255, blank=True)
    reference = models.CharField(max_length=120, blank=True)
    external_id = models.CharField(max_length=160, blank=True)
    amount = models.DecimalField(max_digits=20, decimal_places=4)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.UNMATCHED)
    matched_journal_line = models.ForeignKey(
        "accounting.JournalLine", on_delete=models.PROTECT, null=True, blank=True, related_name="bank_matches"
    )

    class Meta:
        ordering = ["transaction_date", "created_at"]
        constraints = [
            models.CheckConstraint(condition=~Q(amount=0), name="bank_transaction_nonzero_amount"),
            models.UniqueConstraint(
                fields=["organization", "bank_account", "external_id"],
                condition=~Q(external_id=""),
                name="unique_bank_external_transaction",
            ),
        ]
        indexes = [
            models.Index(fields=["organization", "bank_account", "transaction_date"], name="bank_tx_org_date_idx"),
        ]

    def clean(self):
        super().clean()
        if self.bank_account_id and self.organization_id != self.bank_account.organization_id:
            raise ValidationError({"bank_account": "Bank transaction must belong to the same company as its account."})
        if self.statement_import_id and (
            self.statement_import.organization_id != self.organization_id
            or self.statement_import.bank_account_id != self.bank_account_id
        ):
            raise ValidationError({"statement_import": "Import must belong to this company and bank account."})
        if self.status in (self.Status.MATCHED, self.Status.RECONCILED) and not self.matched_journal_line_id:
            raise ValidationError({"matched_journal_line": "A matched transaction requires a ledger line."})
        if self.matched_journal_line_id:
            line = self.matched_journal_line
            if line.organization_id != self.organization_id:
                raise ValidationError({"matched_journal_line": "Matched ledger line must belong to this company."})
            if line.account_id != self.bank_account.ledger_account_id:
                raise ValidationError({"matched_journal_line": "Matched ledger line must use this bank account's ledger account."})
            if line.entry.status not in ("posted", "reversed"):
                raise ValidationError({"matched_journal_line": "Only posted ledger lines can be matched."})
            if line.entry.entry_date != self.transaction_date:
                raise ValidationError({"matched_journal_line": "Bank and ledger transaction dates must match."})
            if line.base_debit_amount - line.base_credit_amount != self.amount:
                raise ValidationError({"matched_journal_line": "Bank amount must equal the signed ledger movement."})

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        if self.organization_id is None:
            raise PermissionDenied("No active organization; refusing to save a bank record.")
        self.full_clean()
        super().save(*args, **kwargs)


class BankReconciliation(TenantModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        COMPLETED = "completed", "Completed"

    bank_account = models.ForeignKey(BankAccount, on_delete=models.PROTECT, related_name="reconciliations")
    start_date = models.DateField()
    end_date = models.DateField()
    statement_closing_balance = models.DecimalField(max_digits=20, decimal_places=4)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    completed_at = models.DateTimeField(null=True, blank=True)
    completed_by = models.ForeignKey("accounts.User", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        ordering = ["-end_date"]
        constraints = [
            models.CheckConstraint(condition=Q(end_date__gte=models.F("start_date")), name="bank_recon_valid_period"),
            models.UniqueConstraint(fields=["organization", "bank_account", "end_date"], name="unique_bank_recon_end_date"),
        ]

    def clean(self):
        super().clean()
        if self.bank_account_id and self.organization_id != self.bank_account.organization_id:
            raise ValidationError({"bank_account": "Reconciliation must belong to the same company as its account."})
        if self.end_date and self.start_date and self.end_date < self.start_date:
            raise ValidationError({"end_date": "The reconciliation end date cannot precede its start date."})

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        if self.organization_id is None:
            raise PermissionDenied("No active organization; refusing to save a bank record.")
        self.full_clean()
        super().save(*args, **kwargs)


class BankReconciliationItem(TenantModel):
    reconciliation = models.ForeignKey(BankReconciliation, on_delete=models.PROTECT, related_name="items")
    transaction = models.OneToOneField(BankTransaction, on_delete=models.PROTECT, related_name="reconciliation_item")

    class Meta:
        ordering = ["created_at"]

    def clean(self):
        super().clean()
        if self.reconciliation_id and self.transaction_id:
            if self.organization_id != self.reconciliation.organization_id or self.organization_id != self.transaction.organization_id:
                raise ValidationError("Reconciliation and transaction must belong to the same company.")
            if self.reconciliation.bank_account_id != self.transaction.bank_account_id:
                raise ValidationError({"transaction": "Transaction belongs to a different bank account."})
            if self.reconciliation.status != BankReconciliation.Status.DRAFT:
                raise ValidationError("Completed reconciliations cannot be changed.")
            if self.transaction.status not in (BankTransaction.Status.MATCHED, BankTransaction.Status.UNMATCHED):
                raise ValidationError({"transaction": "Only unmatched or matched transactions can be reconciled."})

    def save(self, *args, **kwargs):
        if self.organization_id is None:
            self.organization_id = get_current_org_id()
        if self.organization_id is None:
            raise PermissionDenied("No active organization; refusing to save a bank record.")
        self.full_clean()
        super().save(*args, **kwargs)
