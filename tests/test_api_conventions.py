"""API-wide conventions: one error envelope, 401 for signed-out users, JSON 404/500, money as strings,
and trusted front-end origins for authenticated writes."""
import json

import pytest
from django.test import Client, RequestFactory, override_settings

from apps.api.conventions import build_envelope, handler500
from tests.test_properties import PASSWORD, call, make_contact, register, staff_client

pytestmark = pytest.mark.django_db


def assert_envelope(response, status, code):
    assert response.status_code == status, response.content
    assert response["Content-Type"].startswith("application/json")
    body = response.json()
    assert set(body) == {"error"}
    error = body["error"]
    assert set(error) == {"code", "message", "details"}
    assert error["code"] == code
    assert isinstance(error["message"], str) and error["message"]
    assert isinstance(error["details"], dict)
    return error


def test_signed_out_requests_get_401_with_an_envelope():
    client = Client()
    response = client.get("/api/v1/me/")
    assert_envelope(response, 401, "not_authenticated")
    assert response["WWW-Authenticate"] == "Session"
    _, org = register("someone@example.com", "Some Co")
    with_header = Client().get("/api/v1/contacts/", HTTP_X_ORGANIZATION_ID=org)
    assert_envelope(with_header, 401, "not_authenticated")


def test_validation_errors_use_one_shape_whoever_builds_them():
    client, org = register()
    # raised by a DRF serializer
    drf = call(client, "post", "/api/v1/contacts/", org, {})
    error = assert_envelope(drf, 400, "validation_error")
    assert "display_name" in error["details"] and isinstance(error["details"]["display_name"], list)
    assert "display name" in error["message"].lower()

    # built by hand in a view as {"error": {"details": [...]}}
    customer = make_contact(client, org, "Client One", "customer")
    body = {"code": "P1", "name": "Road", "client": customer["id"], "contract_value": "1000"}
    assert call(client, "post", "/api/v1/projects/", org, body).status_code == 201
    duplicate = call(client, "post", "/api/v1/projects/", org, body)
    error = assert_envelope(duplicate, 400, "validation_error")
    assert error["message"] == "Project with this Organization and Code already exists."
    assert "__all__" not in error["details"]
    assert error["details"]["non_field_errors"] and error["message"]

    # a plain {"error": {"message": ...}} body keeps its message and gains the rest
    wrong = Client().post("/api/v1/login/", json.dumps({"email": "x@example.com", "password": "nope"}), content_type="application/json")
    error = assert_envelope(wrong, 401, "not_authenticated")
    assert error["message"] == "Invalid email or password."


def test_permission_not_found_and_method_errors_share_the_envelope():
    client, org = register()
    employee = staff_client(org, "Employee", "emp@example.com")
    assert_envelope(call(employee, "post", "/api/v1/properties/", org, {"name": "x"}), 403, "permission_denied")
    assert_envelope(call(client, "get", "/api/v1/contacts/00000000-0000-0000-0000-000000000000/", org), 404, "not_found")
    assert_envelope(call(client, "delete", "/api/v1/me/", org), 405, "method_not_allowed")
    unknown = call(client, "get", "/api/v1/this-route-does-not-exist/", org)
    assert_envelope(unknown, 404, "not_found")


def test_server_errors_answer_in_json():
    request = RequestFactory().get("/api/v1/anything/")
    response = handler500(request)
    assert response.status_code == 500
    assert json.loads(response.content)["error"]["code"] == "server_error"


def test_envelope_builder_handles_odd_payloads():
    assert build_envelope(400, ["Bad thing."])["error"]["details"] == {"non_field_errors": ["Bad thing."]}
    nested = build_envelope(400, {"lines": [{"revenue_account": ["This field is required."]}]})
    assert nested["error"]["message"] == "lines 1 revenue account: This field is required."
    assert build_envelope(403, {"detail": "Nope."})["error"]["message"] == "Nope."
    assert build_envelope(500, None)["error"]["code"] == "server_error"


def test_money_is_always_a_string():
    client, org = register()
    customer = make_contact(client, org, "Ada Customer", "customer")
    accounts = call(client, "get", "/api/v1/accounts/", org).json()
    revenue = next(a for a in accounts if a["category"] == "income")
    created = call(client, "post", "/api/v1/sales-invoices/", org, {
        "number": "INV-1", "customer": customer["id"], "document_date": "2027-01-10", "due_date": "2027-01-24",
        "currency": "NGN", "lines": [{"description": "Work", "quantity": "1", "unit_price": "1000", "revenue_account": revenue["id"]}]})
    assert created.status_code == 201, created.content
    detail = call(client, "get", f"/api/v1/sales-invoices/{created.json()['id']}/", org).json()
    for key in ("total", "amount_paid", "amount_due"):
        assert isinstance(detail[key], str), (key, detail[key])
    balance_sheet = call(client, "get", "/api/v1/reports/balance-sheet/?as_of=2027-01-31", org).json()

    def numbers(value):
        if isinstance(value, dict):
            for inner in value.values():
                yield from numbers(inner)
        elif isinstance(value, list):
            for inner in value:
                yield from numbers(inner)
        elif isinstance(value, float):
            yield value

    assert list(numbers(balance_sheet)) == []


def test_trusted_frontend_origin_may_write_but_others_are_refused():
    with override_settings(CSRF_TRUSTED_ORIGINS=["https://app.example.com"]):
        client = Client(enforce_csrf_checks=True)
        registered = client.post("/api/v1/register/", json.dumps({
            "email": "fe@example.com", "password": PASSWORD, "full_name": "Fe", "company_name": "Fe Co"}),
            content_type="application/json", HTTP_ORIGIN="https://app.example.com")
        assert registered.status_code == 201
        token = client.cookies["csrftoken"].value
        stranger = client.post("/api/v1/logout/", "{}", content_type="application/json",
                               HTTP_ORIGIN="https://evil.example.net", HTTP_X_CSRFTOKEN=token)
        assert_envelope(stranger, 403, "permission_denied")
        allowed = client.post("/api/v1/logout/", "{}", content_type="application/json",
                              HTTP_ORIGIN="https://app.example.com", HTTP_X_CSRFTOKEN=token)
        assert allowed.status_code == 204
        assert_envelope(client.get("/api/v1/me/"), 401, "not_authenticated")
