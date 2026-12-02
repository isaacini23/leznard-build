from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination


class StandardPagination(PageNumberPagination):
    """Consistent page-number pagination for tenant-scoped API collections."""

    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100

    def get_page_size(self, request):
        raw = request.query_params.get(self.page_size_query_param)
        if raw is None:
            return self.page_size
        try:
            requested = int(raw)
        except (TypeError, ValueError):
            raise ValidationError({self.page_size_query_param: "Use a positive whole number."})
        if requested < 1:
            raise ValidationError({self.page_size_query_param: "Page size must be at least 1."})
        return min(requested, self.max_page_size)


def paginate_queryset(request, queryset, serializer_class, *, context=None):
    """Serialize a queryset into the shared {count, next, previous, results} envelope."""
    paginator = StandardPagination()
    page = paginator.paginate_queryset(queryset, request)
    data = serializer_class(page, many=True, context=context or {}).data
    return paginator.get_paginated_response(data)


def paginate_data(request, queryset, render):
    """Paginate a queryset whose rows need a custom payload instead of a serializer."""
    paginator = StandardPagination()
    page = paginator.paginate_queryset(queryset, request)
    return paginator.get_paginated_response([render(item) for item in page])
