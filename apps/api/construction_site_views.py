"""Project-site and daily site-diary API.

All querysets are tenant-scoped by TenantManager and further restricted to sites
assigned to a site manager. The endpoints deliberately do not touch inventory or
accounting workflows.
"""
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.access.drf import require
from apps.access.services import has_permission
from apps.accounts.models import User
from apps.construction.models import (
    DailySiteReport, Project, ProjectSite, SiteDiaryCorrection, SiteDiaryEntry,
)
from apps.core.tenancy import get_current_org_id


def _has(user, code):
    return has_permission(user, code, organization_id=get_current_org_id())


def _error(exc):
    detail = getattr(exc, "message_dict", None) or getattr(exc, "messages", [str(exc)])
    return Response({"error": {"details": detail}}, status=status.HTTP_400_BAD_REQUEST)


def _save(call):
    try:
        with transaction.atomic():
            return call(), None
    except DjangoValidationError as exc:
        return None, _error(exc)
    except IntegrityError:
        return None, Response(
            {"error": {"details": ["A record with these details already exists."]}},
            status=status.HTTP_409_CONFLICT,
        )


def _site_queryset(user):
    rows = ProjectSite.objects.select_related("project", "site_manager")
    if _has(user, "construction.site.view_all") or _has(user, "construction.site.manage") or _has(user, "construction.project.manage"):
        return rows
    return rows.filter(site_manager=user)


def _report_queryset(user):
    return DailySiteReport.objects.select_related("site", "site__project", "prepared_by").filter(
        site__in=_site_queryset(user)
    )


def _can_write_site(site, user):
    return (
        _has(user, "construction.site.manage")
        or _has(user, "construction.project.manage")
        or site.site_manager_id == user.pk
    )


def _snapshot(report, fields):
    result = {}
    for field in fields:
        value = getattr(report, field)
        result[field] = value.isoformat() if hasattr(value, "isoformat") else value
    return result


class SiteSerializer(serializers.ModelSerializer):
    project = serializers.PrimaryKeyRelatedField(read_only=True)
    project_code = serializers.CharField(source="project.code", read_only=True)
    site_manager_email = serializers.EmailField(source="site_manager.email", read_only=True)

    class Meta:
        model = ProjectSite
        fields = [
            "id", "project", "project_code", "site_code", "name", "address",
            "location_description", "site_type", "site_manager", "site_manager_email",
            "start_date", "expected_completion_date", "status", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "project", "project_code", "site_manager_email", "created_at", "updated_at"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["site_manager"].queryset = User.objects.all()


class DailySiteReportSerializer(serializers.ModelSerializer):
    site = serializers.PrimaryKeyRelatedField(read_only=True)
    site_code = serializers.CharField(source="site.site_code", read_only=True)
    prepared_by_email = serializers.EmailField(source="prepared_by.email", read_only=True)
    submitted_by_email = serializers.EmailField(source="submitted_by.email", read_only=True)
    approved_by_email = serializers.EmailField(source="approved_by.email", read_only=True)

    class Meta:
        model = DailySiteReport
        fields = [
            "id", "site", "site_code", "report_date", "prepared_by", "prepared_by_email",
            "weather", "working_conditions", "workers_on_site", "work_activities",
            "work_progress", "quantities_completed", "materials_received", "materials_used",
            "equipment_present", "delays_and_reasons", "site_instructions",
            "safety_observations", "safety_incidents", "general_remarks", "status",
            "submitted_by", "submitted_by_email", "submitted_at", "approved_by",
            "approved_by_email", "approved_at", "created_at", "updated_at",
        ]
        read_only_fields = [
            "id", "site", "prepared_by", "prepared_by_email", "status", "submitted_by",
            "submitted_by_email", "submitted_at", "approved_by", "approved_by_email",
            "approved_at", "created_at", "updated_at",
        ]


class SiteDiaryEntrySerializer(serializers.ModelSerializer):
    report = serializers.PrimaryKeyRelatedField(read_only=True)
    responsible_person_email = serializers.EmailField(source="responsible_person.email", read_only=True)

    class Meta:
        model = SiteDiaryEntry
        fields = [
            "id", "report", "entry_type", "description", "entry_time",
            "responsible_person", "responsible_person_email", "notes", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "report", "responsible_person_email", "created_at", "updated_at"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["responsible_person"].queryset = User.objects.all()


class SiteDiaryCorrectionSerializer(serializers.ModelSerializer):
    report = serializers.PrimaryKeyRelatedField(read_only=True)
    requested_by = serializers.PrimaryKeyRelatedField(read_only=True)
    decided_by = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = SiteDiaryCorrection
        fields = [
            "id", "report", "reason", "proposed_changes", "status", "requested_by",
            "requested_at", "decided_by", "decided_at", "before_snapshot", "after_snapshot",
        ]
        read_only_fields = [
            "id", "report", "status", "requested_by", "requested_at", "decided_by",
            "decided_at", "before_snapshot", "after_snapshot",
        ]


class _SiteDiaryAPIView(APIView):
    permission_code = None

    def get_permissions(self):
        code = self.permission_code
        if isinstance(code, dict):
            code = code.get(self.request.method) or code.get("GET")
        return [IsAuthenticated(), require(code)()] if code else [IsAuthenticated()]


class ProjectSitesView(_SiteDiaryAPIView):
    permission_code = {"GET": "construction.site.view", "POST": "construction.site.manage"}

    def get(self, request, project_id):
        project = Project.objects.filter(pk=project_id).first()
        if project is None:
            return Response(status=404)
        rows = _site_queryset(request.user).filter(project=project)
        if not rows.exists() and not (
            _has(request.user, "construction.site.view_all")
            or _has(request.user, "construction.site.manage")
            or _has(request.user, "construction.project.manage")
        ):
            return Response(status=404)
        return Response(SiteSerializer(rows, many=True).data)

    def post(self, request, project_id):
        project = Project.objects.filter(pk=project_id).first()
        if project is None:
            return Response(status=404)
        serializer = SiteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        site, error = _save(lambda: serializer.save(project=project))
        return error or Response(SiteSerializer(site).data, status=status.HTTP_201_CREATED)


class ProjectSiteDetailView(_SiteDiaryAPIView):
    permission_code = {"GET": "construction.site.view", "PATCH": "construction.site.manage"}

    def get(self, request, pk):
        site = _site_queryset(request.user).filter(pk=pk).first()
        return Response(SiteSerializer(site).data) if site else Response(status=404)

    def patch(self, request, pk):
        site = _site_queryset(request.user).filter(pk=pk).first()
        if site is None:
            return Response(status=404)
        serializer = SiteSerializer(site, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        saved, error = _save(serializer.save)
        return error or Response(SiteSerializer(saved).data)


class SiteDailyReportsView(_SiteDiaryAPIView):
    permission_code = {"GET": "construction.diary.view", "POST": "construction.diary.prepare"}

    def get(self, request, site_id):
        site = _site_queryset(request.user).filter(pk=site_id).first()
        if site is None:
            return Response(status=404)
        rows = DailySiteReport.objects.filter(site=site).select_related("prepared_by", "submitted_by", "approved_by")
        return Response(DailySiteReportSerializer(rows, many=True).data)

    def post(self, request, site_id):
        site = _site_queryset(request.user).filter(pk=site_id).first()
        if site is None or not _can_write_site(site, request.user):
            return Response(status=404)
        serializer = DailySiteReportSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        report, error = _save(lambda: serializer.save(site=site, prepared_by=request.user))
        return error or Response(DailySiteReportSerializer(report).data, status=status.HTTP_201_CREATED)


class DailySiteReportDetailView(_SiteDiaryAPIView):
    permission_code = {"GET": "construction.diary.view", "PATCH": "construction.diary.prepare"}

    def get(self, request, pk):
        report = _report_queryset(request.user).filter(pk=pk).first()
        return Response(DailySiteReportSerializer(report).data) if report else Response(status=404)

    def patch(self, request, pk):
        report = _report_queryset(request.user).filter(pk=pk).first()
        if report is None or not _can_write_site(report.site, request.user):
            return Response(status=404)
        if report.status != DailySiteReport.Status.DRAFT:
            return Response(
                {"error": {"message": "Submitted and approved reports require an audited correction."}},
                status=status.HTTP_409_CONFLICT,
            )
        serializer = DailySiteReportSerializer(report, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        saved, error = _save(serializer.save)
        return error or Response(DailySiteReportSerializer(saved).data)


class SubmitDailySiteReportView(_SiteDiaryAPIView):
    permission_code = "construction.diary.submit"

    def post(self, request, pk):
        report = _report_queryset(request.user).filter(pk=pk).first()
        if report is None or not _can_write_site(report.site, request.user):
            return Response(status=404)
        if report.status != DailySiteReport.Status.DRAFT:
            return Response({"error": {"message": "Only draft reports can be submitted."}}, status=400)
        report.status = DailySiteReport.Status.SUBMITTED
        report.submitted_by = request.user
        report.submitted_at = timezone.now()
        saved, error = _save(report.save)
        return error or Response(DailySiteReportSerializer(report).data)


class ApproveDailySiteReportView(_SiteDiaryAPIView):
    permission_code = "construction.diary.approve"

    def post(self, request, pk):
        report = _report_queryset(request.user).filter(pk=pk).first()
        if report is None:
            return Response(status=404)
        if report.status != DailySiteReport.Status.SUBMITTED:
            return Response({"error": {"message": "Only submitted reports can be approved."}}, status=400)
        report.status = DailySiteReport.Status.APPROVED
        report.approved_by = request.user
        report.approved_at = timezone.now()
        saved, error = _save(report.save)
        return error or Response(DailySiteReportSerializer(report).data)


class DailySiteReportEntriesView(_SiteDiaryAPIView):
    permission_code = {"GET": "construction.diary.view", "POST": "construction.diary.prepare"}

    def get(self, request, report_id):
        report = _report_queryset(request.user).filter(pk=report_id).first()
        if report is None:
            return Response(status=404)
        rows = SiteDiaryEntry.objects.filter(report=report).select_related("responsible_person")
        return Response(SiteDiaryEntrySerializer(rows, many=True).data)

    def post(self, request, report_id):
        report = _report_queryset(request.user).filter(pk=report_id).first()
        if report is None or not _can_write_site(report.site, request.user):
            return Response(status=404)
        if report.status != DailySiteReport.Status.DRAFT:
            return Response({"error": {"message": "Entries cannot be added after submission."}}, status=409)
        serializer = SiteDiaryEntrySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entry, error = _save(lambda: serializer.save(report=report))
        return error or Response(SiteDiaryEntrySerializer(entry).data, status=status.HTTP_201_CREATED)


class DailySiteReportCorrectionsView(_SiteDiaryAPIView):
    permission_code = {"GET": "construction.diary.view", "POST": "construction.diary.correct"}

    def get(self, request, report_id):
        report = _report_queryset(request.user).filter(pk=report_id).first()
        if report is None:
            return Response(status=404)
        rows = SiteDiaryCorrection.objects.filter(report=report).select_related("requested_by", "decided_by")
        return Response(SiteDiaryCorrectionSerializer(rows, many=True).data)

    def post(self, request, report_id):
        report = _report_queryset(request.user).filter(pk=report_id).first()
        if report is None:
            return Response(status=404)
        if report.status == DailySiteReport.Status.DRAFT:
            return Response({"error": {"message": "Submit the report before requesting a correction."}}, status=400)
        serializer = SiteDiaryCorrectionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        correction, error = _save(
            lambda: serializer.save(report=report, requested_by=request.user)
        )
        return error or Response(SiteDiaryCorrectionSerializer(correction).data, status=status.HTTP_201_CREATED)


class ApplyDiaryCorrectionView(_SiteDiaryAPIView):
    permission_code = "construction.diary.correct"

    @transaction.atomic
    def post(self, request, pk):
        correction = SiteDiaryCorrection.objects.select_for_update().select_related(
            "report", "report__site"
        ).filter(pk=pk, report__site__in=_site_queryset(request.user)).first()
        if correction is None:
            return Response(status=404)
        if correction.status != SiteDiaryCorrection.Status.PENDING:
            return Response({"error": {"message": "This correction has already been decided."}}, status=400)
        report = DailySiteReport.objects.select_for_update().get(pk=correction.report_id)
        before = _snapshot(report, correction.proposed_changes)
        for field, value in correction.proposed_changes.items():
            setattr(report, field, value)
        report._correction_in_progress = True
        try:
            report.save()
        except DjangoValidationError as exc:
            return _error(exc)
        correction.before_snapshot = before
        correction.after_snapshot = _snapshot(report, correction.proposed_changes)
        correction.status = SiteDiaryCorrection.Status.APPLIED
        correction.decided_by = request.user
        correction.decided_at = timezone.now()
        correction.save()
        return Response(SiteDiaryCorrectionSerializer(correction).data)


class RejectDiaryCorrectionView(_SiteDiaryAPIView):
    permission_code = "construction.diary.correct"

    def post(self, request, pk):
        correction = SiteDiaryCorrection.objects.select_related("report", "report__site").filter(
            pk=pk, report__site__in=_site_queryset(request.user),
            status=SiteDiaryCorrection.Status.PENDING,
        ).first()
        if correction is None:
            return Response(status=404)
        correction.status = SiteDiaryCorrection.Status.REJECTED
        correction.decided_by = request.user
        correction.decided_at = timezone.now()
        saved, error = _save(correction.save)
        return error or Response(SiteDiaryCorrectionSerializer(correction).data)
