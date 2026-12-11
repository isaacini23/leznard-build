"""Late fees, reminders, owner payouts and the tenant portal."""
from datetime import date

from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from django.db.models import Q, Sum

from apps.access.drf import require
from apps.contacts.models import Contact
from apps.core.tenancy import organization_context
from apps.properties import services, tenant_space
from apps.payments.models import Payment, PaymentAllocation
from apps.sales.models import SalesInvoice
from apps.properties.models import (
    MaintenanceRequest,
    OwnerPayout,
    Property,
    RentSchedule,
    Tenancy,
    TenantPortalAccess,
)

from .property_views import DepositTransactionSerializer, _deposit_payload


def _error(exc):
    detail = getattr(exc, "message_dict", None) or getattr(exc, "messages", [str(exc)])
    return Response({"error": {"details": detail}}, status=400)


def _truthy(value):
    return value in (True, "true", "1", 1)


def _date(value, field, required=True):
    if not value:
        if required:
            raise ValidationError({field: "This date is required."})
        return None
    try:
        return date.fromisoformat(str(value))
    except ValueError:
        raise ValidationError({field: "Use a date like 2027-01-31."})


# ---- late fees and reminders --------------------------------------------------------


class ApplyLateFeesView(APIView):
    """POST /rent-schedules/apply-late-fees/ {post?}: charge every overdue rent its late fee, once."""

    def get_permissions(self):
        return [IsAuthenticated(), require("properties.lease.manage")()]

    def post(self, request):
        try:
            result = tenant_space.apply_late_fees(
                timezone.localdate(), post=_truthy(request.data.get("post")), posted_by=request.user
            )
        except DjangoValidationError as exc:
            return _error(exc)
        return Response(result)


class RentRemindersView(APIView):
    """GET /reports/rent-reminders/?days_before=3: message text for each overdue or soon-due rent."""

    def get_permissions(self):
        return [IsAuthenticated(), require("properties.lease.view")()]

    def get(self, request):
        try:
            days = int(request.query_params.get("days_before", 3))
            if not 0 <= days <= 60:
                raise ValueError
        except ValueError:
            raise ValidationError({"days_before": "Use a whole number from 0 to 60."})
        return Response(tenant_space.rent_reminders(timezone.localdate(), days_before=days))


# ---- owner payouts -----------------------------------------------------------------------


class OwnerPayoutSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.display_name", read_only=True)

    class Meta:
        model = OwnerPayout
        fields = ["id", "property", "owner", "owner_name", "period_start", "period_end",
                  "amount", "payout_date", "reference"]


class OwnerPayoutsView(APIView):
    def get_permissions(self):
        code = "properties.profitability.view" if self.request.method == "GET" else "properties.payment.record"
        return [IsAuthenticated(), require(code)()]

    def get(self, request, property_id):
        prop = Property.objects.filter(pk=property_id).first()
        if prop is None:
            return Response(status=404)
        return Response(OwnerPayoutSerializer(OwnerPayout.objects.filter(property=prop), many=True).data)

    def post(self, request, property_id):
        prop = Property.objects.filter(pk=property_id).first()
        if prop is None:
            return Response(status=404)
        data = request.data
        owner = Contact.objects.filter(pk=data.get("owner")).first() if data.get("owner") else None
        if owner is None:
            raise ValidationError({"owner": "Choose the owner to pay."})
        try:
            payout = tenant_space.record_owner_payout(
                prop, owner_id=owner.pk,
                period_start=_date(data.get("period_start"), "period_start"),
                period_end=_date(data.get("period_end"), "period_end"),
                amount=data.get("amount"), payout_date=_date(data.get("payout_date"), "payout_date", False),
                account_id=data.get("account") or None, reference=str(data.get("reference") or ""),
                posted_by=request.user,
            )
        except DjangoValidationError as exc:
            return _error(exc)
        return Response(OwnerPayoutSerializer(payout).data, status=status.HTTP_201_CREATED)


# ---- tenant portal: invitations (landlord side) ---------------------------------------


class PortalInviteView(APIView):
    """POST /contacts/{id}/portal-invite/: a one-time code the tenant uses to open their portal."""

    def get_permissions(self):
        return [IsAuthenticated(), require("properties.lease.manage")()]

    def post(self, request, contact_id):
        contact = Contact.objects.filter(pk=contact_id).first()
        if contact is None:
            return Response(status=404)
        try:
            invitation, token = tenant_space.create_portal_invitation(contact, created_by=request.user)
        except DjangoValidationError as exc:
            return _error(exc)
        return Response({"token": token, "expires_at": invitation.expires_at}, status=status.HTTP_201_CREATED)


# ---- tenant portal: the tenant's own view ---------------------------------------------------


class PortalCompaniesView(APIView):
    """List only the organizations where the signed-in user has active tenant portal access."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        accesses = TenantPortalAccess.objects.filter(
            user=request.user, is_active=True
        ).select_related("organization").order_by("organization__name")
        companies = {}
        for access in accesses:
            companies.setdefault(str(access.organization_id), {
                "id": str(access.organization_id),
                "name": access.organization.name,
            })
        return Response(list(companies.values()))


class _PortalView(APIView):
    """Signed-in tenants only see their own records, in the company they were invited by."""

    permission_classes = [IsAuthenticated]

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        accesses = list(
            TenantPortalAccess.objects.filter(user=request.user, is_active=True).select_related("organization")
        )
        wanted = request.query_params.get("company")
        if wanted:
            accesses = [a for a in accesses if str(a.organization_id) == wanted]
        if not accesses:
            raise PermissionDenied("You do not have tenant portal access.")
        if len(accesses) > 1:
            raise serializers.ValidationError({"company": "Choose a company with ?company=<id>."})
        self.access = accesses[0]

    def contact(self):
        """The tenant's contact record. Call inside organization_context (contacts are company data)."""
        return Contact.objects.get(pk=self.access.contact_id)


class PortalAcceptView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            access = tenant_space.accept_portal_invitation(request.user, request.data.get("token"))
        except DjangoValidationError as exc:
            return _error(exc)
        return Response({"company": str(access.organization_id), "tenant": str(access.contact_id)},
                        status=status.HTTP_201_CREATED)


class PortalHomeView(_PortalView):
    def get(self, request):
        with organization_context(self.access.organization_id):
            tenancies = Tenancy.objects.filter(tenant_id=self.access.contact_id).select_related("unit__property")
            return Response({
                "company": self.access.organization.name,
                "base_currency": self.access.organization.base_currency,
                "tenant": self.contact().display_name,
                "tenancies": [{
                    "id": str(t.pk), "unit_id": str(t.unit_id),
                    "property": t.unit.property.name, "unit": t.unit.label,
                    "status": t.status, "start_date": t.start_date, "end_date": t.end_date,
                    "rent_amount": str(t.rent_amount), "rent_frequency": t.rent_frequency,
                } for t in tenancies],
            })


class PortalRentView(_PortalView):
    def get(self, request):
        with organization_context(self.access.organization_id):
            return Response(tenant_space.portal_rent(self.contact()))


class PortalDepositView(_PortalView):
    def get(self, request):
        with organization_context(self.access.organization_id):
            tenancy = (
                Tenancy.objects.filter(tenant_id=self.access.contact_id)
                .exclude(status=Tenancy.Status.DRAFT).order_by("-start_date").first()
            )
            if tenancy is None:
                return Response({"held": "0.00", "transactions": []})
            payload = _deposit_payload(tenancy)
            return Response({k: payload[k] for k in ("agreed", "received", "deducted", "refunded", "held", "transactions")})


class PortalMaintenanceSerializer(serializers.ModelSerializer):
    unit_label = serializers.CharField(source="unit.label", read_only=True, default=None)

    class Meta:
        model = MaintenanceRequest
        fields = ["id", "unit", "unit_label", "title", "description", "category", "priority",
                  "status", "reported_date", "completed_date", "resolution_notes"]


class PortalMaintenanceView(_PortalView):
    def get(self, request):
        with organization_context(self.access.organization_id):
            qs = MaintenanceRequest.objects.filter(reported_by_id=self.access.contact_id).select_related("unit")
            return Response(PortalMaintenanceSerializer(qs, many=True).data)

    def post(self, request):
        data = request.data
        with organization_context(self.access.organization_id):
            try:
                obj = tenant_space.portal_report_repair(
                    self.contact(), unit_id=data.get("unit"), title=data.get("title", ""),
                    description=str(data.get("description") or ""),
                    category=data.get("category") if data.get("category") in MaintenanceRequest.Category.values else "other",
                    priority=data.get("priority") if data.get("priority") in MaintenanceRequest.Priority.values else "normal",
                )
            except DjangoValidationError as exc:
                return _error(exc)
            return Response(PortalMaintenanceSerializer(obj).data, status=status.HTTP_201_CREATED)



# ---- renter self-service read APIs ------------------------------------------------------


def _portal_tenancies(contact_id):
    return Tenancy.objects.filter(tenant_id=contact_id).select_related(
        "unit__property", "unit__building"
    ).order_by("-start_date", "-created_at")


def _portal_tenancy_payload(tenancy):
    unit = tenancy.unit
    prop = unit.property
    building = unit.building
    return {
        "id": str(tenancy.pk),
        "status": tenancy.status,
        "start_date": tenancy.start_date.isoformat(),
        "end_date": tenancy.end_date.isoformat() if tenancy.end_date else None,
        "rent_amount": str(tenancy.rent_amount),
        "rent_frequency": tenancy.rent_frequency,
        "deposit_amount": str(tenancy.deposit_amount),
        "property": {
            "id": str(prop.pk),
            "name": prop.name,
            "address_line": prop.address_line,
            "city": prop.city,
            "state": prop.state,
            "country": prop.country,
        },
        "unit": {
            "id": str(unit.pk),
            "label": unit.label,
            "unit_type": unit.unit_type,
            "floor": unit.floor,
            "bedrooms": unit.bedrooms,
            "bathrooms": unit.bathrooms,
            "building": (
                {"id": str(building.pk), "name": building.name}
                if building else None
            ),
        },
    }


class PortalTenancyListView(_PortalView):
    """GET /portal/tenancies/: all tenancies belonging to this portal contact."""

    def get(self, request):
        with organization_context(self.access.organization_id):
            rows = [_portal_tenancy_payload(t) for t in _portal_tenancies(self.access.contact_id)]
            return Response(rows)


class PortalTenancyDetailView(_PortalView):
    """GET /portal/tenancies/{id}/: only a tenancy owned by the authenticated portal contact."""

    def get(self, request, tenancy_id):
        with organization_context(self.access.organization_id):
            tenancy = _portal_tenancies(self.access.contact_id).filter(pk=tenancy_id).first()
            if tenancy is None:
                return Response(status=status.HTTP_404_NOT_FOUND)
            return Response(_portal_tenancy_payload(tenancy))


class PortalRentScheduleListView(_PortalView):
    """Read-only rent schedule summary for this renter's own tenancies."""

    def get(self, request):
        with organization_context(self.access.organization_id):
            schedules = RentSchedule.objects.filter(
                tenancy__tenant_id=self.access.contact_id
            ).select_related("tenancy").order_by("next_invoice_date")
            return Response([{
                "id": str(schedule.pk),
                "tenancy_id": str(schedule.tenancy_id),
                "tenancy_status": schedule.tenancy.status,
                "next_invoice_date": schedule.next_invoice_date.isoformat(),
                "billing_day": schedule.billing_day,
                "due_days": schedule.due_days,
                "is_active": schedule.is_active,
                "rent_amount": str(schedule.tenancy.rent_amount),
                "rent_frequency": schedule.tenancy.rent_frequency,
            } for schedule in schedules])


def _portal_invoices(contact_id):
    """Only posted rent invoices (including linked late-fee invoices) for this tenant."""
    return SalesInvoice.objects.filter(
        customer_id=contact_id,
        status=SalesInvoice.Status.POSTED,
    ).filter(
        Q(tenancy__tenant_id=contact_id)
        | Q(late_fee_charge__tenancy__tenant_id=contact_id)
    ).distinct().order_by("-document_date", "-created_at")


def _portal_invoice_payload(invoice):
    paid = PaymentAllocation.objects.filter(
        sales_invoice=invoice,
        payment__status=Payment.Status.POSTED,
        payment__payment_type=Payment.Type.CUSTOMER_RECEIPT,
    ).aggregate(total=Sum("amount"))["total"] or 0
    total = invoice.total
    due = max(total - paid, 0)
    return {
        "id": str(invoice.pk),
        "number": invoice.number,
        "document_date": invoice.document_date.isoformat(),
        "due_date": invoice.due_date.isoformat(),
        "status": invoice.status,
        "currency": invoice.currency,
        "subtotal": format(invoice.subtotal, ".4f"),
        "tax_total": format(invoice.tax_total, ".4f"),
        "total": format(total, ".4f"),
        "amount_paid": format(paid, ".4f"),
        "amount_due": format(due, ".4f"),
        "lines": [{
            "description": line.description,
            "quantity": str(line.quantity),
            "unit_price": str(line.unit_price),
            "discount_amount": str(line.discount_amount),
            "tax_amount": str(line.tax_amount),
            "line_total": str(line.net_amount + line.tax_amount),
        } for line in invoice.lines.all()],
    }


class PortalInvoiceListView(_PortalView):
    """GET /portal/invoices/: posted rent invoices issued to this renter only."""

    def get(self, request):
        with organization_context(self.access.organization_id):
            invoices = _portal_invoices(self.access.contact_id).prefetch_related("lines")
            return Response([_portal_invoice_payload(invoice) for invoice in invoices])


class PortalInvoiceDetailView(_PortalView):
    """GET /portal/invoices/{id}/: renter-owned rent invoice, otherwise 404."""

    def get(self, request, invoice_id):
        with organization_context(self.access.organization_id):
            invoice = _portal_invoices(self.access.contact_id).filter(pk=invoice_id).prefetch_related(
                "lines"
            ).first()
            if invoice is None:
                return Response(status=status.HTTP_404_NOT_FOUND)
            return Response(_portal_invoice_payload(invoice))


def _portal_receipt_payload(payment, contact_id):
    allocations = PaymentAllocation.objects.filter(
        payment=payment,
        sales_invoice__in=_portal_invoices(contact_id),
    ).select_related("sales_invoice")
    return {
        "id": str(payment.pk),
        "receipt_number": payment.reference or str(payment.pk),
        "payment_date": payment.payment_date.isoformat(),
        "amount": str(payment.amount),
        "currency": payment.currency,
        "method": payment.method,
        "reference": payment.reference,
        "status": payment.status,
        "rent_allocations": [{
            "invoice_id": str(allocation.sales_invoice_id),
            "invoice_number": allocation.sales_invoice.number,
            "amount": str(allocation.amount),
        } for allocation in allocations],
        "amount_allocated_to_rent": format(sum(
            (allocation.amount for allocation in allocations), start=0
        ), ".4f"),
    }


class PortalPaymentListView(_PortalView):
    """Read-only history of posted receipts allocated to the renter's own rent invoices.

    The existing Payment record is the receipt record. Leznard does not currently
    generate a separate downloadable receipt document.
    """

    def get(self, request):
        with organization_context(self.access.organization_id):
            invoices = _portal_invoices(self.access.contact_id)
            payments = Payment.objects.filter(
                contact_id=self.access.contact_id,
                payment_type=Payment.Type.CUSTOMER_RECEIPT,
                status=Payment.Status.POSTED,
                allocations__sales_invoice__in=invoices,
            ).distinct().order_by("-payment_date", "-created_at")
            return Response([
                _portal_receipt_payload(payment, self.access.contact_id)
                for payment in payments
            ])
