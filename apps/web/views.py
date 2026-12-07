"""The installable web app: one HTML shell, a service worker and a manifest.

All data comes from the JSON API under /api/v1/ using the signed-in session."""
from pathlib import Path

from django.http import HttpResponse
from django.shortcuts import render
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie

STATIC = Path(__file__).parent / "static" / "web"


@ensure_csrf_cookie
@never_cache
def index(request, path=""):
    return render(request, "web/index.html")


@never_cache
def service_worker(request):
    # Served from /app/ so its scope covers the whole app.
    return HttpResponse((STATIC / "sw.js").read_text(), content_type="application/javascript")


def manifest(request):
    return HttpResponse((STATIC / "manifest.webmanifest").read_text(), content_type="application/manifest+json")
