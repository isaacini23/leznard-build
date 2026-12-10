from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path, re_path

from apps.api.conventions import api_not_found


def health(request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("health/", health),
    path("api/v1/", include("apps.api.urls")),
    re_path(r"^api/", api_not_found),
]

handler404 = "apps.api.conventions.handler404"
handler500 = "apps.api.conventions.handler500"