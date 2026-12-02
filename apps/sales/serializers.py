from decimal import Decimal

from django.db.models import Sum
from rest_framework import serializers

from apps.accounting.models import Account
from apps.contacts.models import Contact
from apps.payments.models import Payment, PaymentAllocation
from apps.properties.models import Property

from .models import PurchaseBill, PurchaseBillLine, SalesInvoice, SalesInvoiceLine


def _document_paid(document, document_field):
    return PaymentAllocation.unscoped.filter(
        **{document_field: document, "payment__status": Payment.Status.POSTED}
    ).aggregate(total=Sum("amount"))["total"] or Decimal("0.0000")


def _payment_status(document, paid):
    if document.status != document.Status.POSTED:
        return "not_posted"
    if paid <= 0:
        return "unpaid"
    if paid >= document.total:
        return "paid"
    return "partially_paid"


class _CompanyAccountField(serializers.PrimaryKeyRelatedField):
    """An account of one category belonging to the active company.

    The company is read from the serializer context when a value is validated. Nested line
    serializers are created before they are attached to their parent, so their context is not
    available in __init__; resolving the queryset lazily is what makes valid accounts selectable."""

    def __init__(self, *, category, **kwargs):
        self.category = category
        kwargs.setdefault("queryset", Account.objects.none())
        super().__init__(**kwargs)

    def get_queryset(self):
        org_id = self.context.get("organization_id")
        if not org_id:
            return Account.unscoped.none()
        return Account.unscoped.filter(organization_id=org_id, category=self.category, is_active=True)


class SalesInvoiceLineSerializer(serializers.ModelSerializer):
    revenue_account = _CompanyAccountField(category=Account.Category.INCOME)
    tax_account = _CompanyAccountField(category=Account.Category.LIABILITY, required=False, allow_null=True)

    class Meta:
        model = SalesInvoiceLine
        fields = ("id", "description", "quantity", "unit_price", "discount_amount", "tax_amount", "revenue_account", "tax_account", "net_amount")
        read_only_fields = ("id", "net_amount")



class PurchaseBillLineSerializer(serializers.ModelSerializer):
    expense_account = _CompanyAccountField(category=Account.Category.EXPENSE)
    tax_account = _CompanyAccountField(category=Account.Category.ASSET, required=False, allow_null=True)

    class Meta:
        model = PurchaseBillLine
        fields = ("id", "description", "quantity", "unit_price", "discount_amount", "tax_amount", "expense_account", "tax_account", "net_amount")
        read_only_fields = ("id", "net_amount")



class SalesInvoiceSerializer(serializers.ModelSerializer):
    customer = serializers.PrimaryKeyRelatedField(queryset=Contact.objects.none())
    lines = SalesInvoiceLineSerializer(many=True, allow_empty=False)
    subtotal = serializers.DecimalField(max_digits=20, decimal_places=4, read_only=True)
    tax_total = serializers.DecimalField(max_digits=20, decimal_places=4, read_only=True)
    total = serializers.DecimalField(max_digits=20, decimal_places=4, read_only=True)
    amount_paid = serializers.SerializerMethodField()
    amount_due = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()

    class Meta:
        model = SalesInvoice
        fields = ("id", "number", "customer", "tenancy", "document_date", "due_date", "currency", "exchange_rate", "notes", "status", "lines", "subtotal", "tax_total", "total", "amount_paid", "amount_due", "payment_status", "journal_entry", "posted_at", "created_at", "updated_at")
        read_only_fields = ("id", "tenancy", "status", "journal_entry", "posted_at", "created_at", "updated_at", "amount_paid", "amount_due", "payment_status")

    def get_amount_paid(self, obj):
        return _document_paid(obj, "sales_invoice")

    def get_amount_due(self, obj):
        return max(obj.total - self.get_amount_paid(obj), Decimal("0.0000"))

    def get_payment_status(self, obj):
        return _payment_status(obj, self.get_amount_paid(obj))

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        org_id = self.context.get("organization_id")
        if org_id:
            self.fields["customer"].queryset = Contact.unscoped.filter(organization_id=org_id, is_active=True)

    def create(self, validated_data):
        lines = validated_data.pop("lines")
        invoice = SalesInvoice.objects.create(**validated_data)
        for line in lines:
            SalesInvoiceLine.objects.create(invoice=invoice, **line)
        return invoice

    def update(self, instance, validated_data):
        lines = validated_data.pop("lines", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        if lines is not None:
            instance.lines.all().delete()
            for line in lines:
                SalesInvoiceLine.objects.create(invoice=instance, **line)
        return instance


class PurchaseBillSerializer(serializers.ModelSerializer):
    supplier = serializers.PrimaryKeyRelatedField(queryset=Contact.objects.none())
    lines = PurchaseBillLineSerializer(many=True, allow_empty=False)
    subtotal = serializers.DecimalField(max_digits=20, decimal_places=4, read_only=True)
    tax_total = serializers.DecimalField(max_digits=20, decimal_places=4, read_only=True)
    total = serializers.DecimalField(max_digits=20, decimal_places=4, read_only=True)
    amount_paid = serializers.SerializerMethodField()
    amount_due = serializers.SerializerMethodField()
    payment_status = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseBill
        fields = ("id", "number", "supplier", "supplier_reference", "property", "document_date", "due_date", "currency", "exchange_rate", "notes", "status", "lines", "subtotal", "tax_total", "total", "amount_paid", "amount_due", "payment_status", "journal_entry", "posted_at", "created_at", "updated_at")
        read_only_fields = ("id", "status", "journal_entry", "posted_at", "created_at", "updated_at", "amount_paid", "amount_due", "payment_status")

    def get_amount_paid(self, obj):
        return _document_paid(obj, "purchase_bill")

    def get_amount_due(self, obj):
        return max(obj.total - self.get_amount_paid(obj), Decimal("0.0000"))

    def get_payment_status(self, obj):
        return _payment_status(obj, self.get_amount_paid(obj))

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        org_id = self.context.get("organization_id")
        if org_id:
            self.fields["supplier"].queryset = Contact.unscoped.filter(organization_id=org_id, is_active=True)
            self.fields["property"].queryset = Property.unscoped.filter(organization_id=org_id)
        else:
            self.fields["property"].queryset = Property.unscoped.none()

    def create(self, validated_data):
        lines = validated_data.pop("lines")
        bill = PurchaseBill.objects.create(**validated_data)
        for line in lines:
            PurchaseBillLine.objects.create(bill=bill, **line)
        return bill

    def update(self, instance, validated_data):
        lines = validated_data.pop("lines", None)
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        if lines is not None:
            instance.lines.all().delete()
            for line in lines:
                PurchaseBillLine.objects.create(bill=instance, **line)
        return instance
