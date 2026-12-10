"""API-wide response conventions.

* Every error under /api/ has one shape::

      {"error": {"code": "validation_error", "message": "...", "details": {"field": ["..."]}}}

  `details` is always an object keyed by field (`non_field_errors` for problems that belong to no
  field). Individual views may keep building their own `{"error": {...}}` bodies; the middleware
  below fills in whatever is missing, so the contract does not depend on every call site.
* Signed-out requests get 401 (not 403), so a client can tell "sign in again" from "not allowed".
* Money (Decimal) is always rendered as a string, never a float.
* Unknown /api/ URLs and server errors answer in JSON, not HTML.
"""
import json
from decimal import Decimal

from django.conf import settings
from django.http import JsonResponse
from django.views import defaults
from rest_framework import authentication
from rest_framework.renderers import JSONRenderer
from rest_framework.utils import encoders

NON_FIELD = "non_field_errors"
CODES = {
    400: "validation_error", 401: "not_authenticated", 403: "permission_denied", 404: "not_found",
    405: "method_not_allowed", 409: "conflict", 415: "unsupported_media_type", 429: "throttled",
}
DEFAULT_MESSAGES = {
    400: "The request could not be processed.", 401: "Authentication required.",
    403: "You do not have permission to do this.", 404: "Not found.", 405: "Method not allowed.",
    409: "This conflicts with the current state of the record.", 429: "Too many requests. Try again shortly.",
}


def error_code(status):
    return CODES.get(status, "server_error" if status >= 500 else "error")


def _strings(value):
    """A list of plain strings from whatever DRF, Django or a view put in a field's slot."""
    if value is None:
        return []
    if isinstance(value, (list, tuple)):
        return [item if isinstance(item, (dict, list)) else str(item) for item in value]
    if isinstance(value, dict):
        return [value]
    return [str(value)]


def normalise_details(details):
    if details in (None, "", [], {}):
        return {}
    if isinstance(details, dict):
        out = {}
        for key, value in details.items():
            key = NON_FIELD if str(key) == "__all__" else str(key)  # Django's name for "no particular field"
            value = value if isinstance(value, dict) else _strings(value)
            out[key] = out[key] + value if key in out and isinstance(value, list) and isinstance(out[key], list) else value
        return out
    return {NON_FIELD: _strings(details)}


def _collect(value, path=""):
    if isinstance(value, dict):
        for key, inner in value.items():
            yield from _collect(inner, f"{path}.{key}" if path else str(key))
    elif isinstance(value, list):
        for index, inner in enumerate(value, start=1):
            if isinstance(inner, (dict, list)):
                yield from _collect(inner, f"{path}.{index}" if path else str(index))
            else:
                yield path or NON_FIELD, str(inner)
    elif value is not None:
        yield path or NON_FIELD, str(value)


def summarise(details, fallback):
    parts, seen = [], set()
    for field, text in _collect(details):
        line = text if field.split(".")[-1] in (NON_FIELD, "detail", "__all__") else f"{field.replace('_', ' ').replace('.', ' ')}: {text}"
        if line not in seen:
            seen.add(line)
            parts.append(line)
        if len(parts) == 3:
            break
    return "; ".join(parts) or fallback


def build_envelope(status, payload):
    message = code = None
    if isinstance(payload, dict) and isinstance(payload.get("error"), dict):
        err = payload["error"]
        message, code, details = err.get("message"), err.get("code"), err.get("details")
    elif isinstance(payload, dict) and set(payload) == {"detail"}:
        message, details = str(payload["detail"]), None
    elif isinstance(payload, str):
        message, details = payload, None
    else:
        details = payload
    details = normalise_details(details)
    fallback = DEFAULT_MESSAGES.get(status, "Something went wrong." if status >= 500 else "Request failed.")
    return {"error": {"code": code or error_code(status), "message": message or summarise(details, fallback), "details": details}}


class ApiErrorEnvelopeMiddleware:
    """Put every error response under /api/ into the standard envelope."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if request.path.startswith("/api/") and response.status_code >= 400:
            self._normalise(response)
        return response

    @staticmethod
    def _normalise(response):
        status = response.status_code
        if "json" in (response.get("Content-Type") or ""):
            try:
                payload = json.loads(response.content)
            except ValueError:
                payload = None
        elif status >= 500 and settings.DEBUG:
            return  # keep Django's debug page for developers
        else:
            payload = None
        body = json.dumps(build_envelope(status, payload)).encode()
        response.content = body
        response["Content-Type"] = "application/json"
        if response.has_header("Content-Length"):
            response["Content-Length"] = str(len(body))


class SessionAuthentication401(authentication.SessionAuthentication):
    """Session login that answers 401 (with WWW-Authenticate) to signed-out requests."""

    def authenticate_header(self, request):
        return "Session"


class _DecimalEncoder(encoders.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, Decimal):
            return format(obj, "f")
        return super().default(obj)


class DecimalStringJSONRenderer(JSONRenderer):
    encoder_class = _DecimalEncoder


def _json_error(status):
    return JsonResponse(build_envelope(status, None), status=status)


def api_not_found(request, *args, **kwargs):
    return _json_error(404)


def handler404(request, exception=None):
    if request.path.startswith("/api/"):
        return _json_error(404)
    return defaults.page_not_found(request, exception)


def handler500(request):
    if request.path.startswith("/api/"):
        return _json_error(500)
    return defaults.server_error(request)
