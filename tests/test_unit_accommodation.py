import pytest

from tests.test_properties import call, make_property, register


pytestmark = pytest.mark.django_db


def test_nigerian_accommodation_types_accept_expected_room_and_bathroom_details():
    client, org_id = register()
    prop = make_property(client, org_id).json()
    url = f"/api/v1/properties/{prop['id']}/units/"

    cases = [
        {
            "label": "Room 1",
            "unit_type": "room",
            "accommodation_type": "single_room",
            "bathroom_type": "shared",
        },
        {
            "label": "Room 2",
            "unit_type": "room",
            "accommodation_type": "self_contained",
            "bathroom_type": "private",
            "bathrooms": 1,
        },
        {
            "label": "RP 1",
            "unit_type": "flat",
            "accommodation_type": "room_and_parlour",
            "bedrooms": 1,
            "bathrooms": 1,
        },
        {
            "label": "Flat 2B",
            "unit_type": "flat",
            "accommodation_type": "flat",
            "bedrooms": 2,
            "bathrooms": 2,
        },
        {
            "label": "Bungalow 2B",
            "unit_type": "house",
            "accommodation_type": "bungalow",
            "bedrooms": 2,
            "bathrooms": 2,
        },
    ]

    for case in cases:
        response = call(client, "post", url, org_id, case)
        assert response.status_code == 201, response.content
        saved = response.json()
        assert saved["accommodation_type"] == case["accommodation_type"]
        assert saved["bathroom_type"] == case.get("bathroom_type", "")


def test_accommodation_validation_rejects_inconsistent_room_details():
    client, org_id = register()
    prop = make_property(client, org_id).json()
    url = f"/api/v1/properties/{prop['id']}/units/"

    missing_single_room_bathroom = call(
        client, "post", url, org_id,
        {
            "label": "Bad room",
            "unit_type": "room",
            "accommodation_type": "single_room",
        },
    )
    assert missing_single_room_bathroom.status_code == 400

    shared_self_contained = call(
        client, "post", url, org_id,
        {
            "label": "Bad self-contained",
            "unit_type": "room",
            "accommodation_type": "self_contained",
            "bathroom_type": "shared",
            "bathrooms": 1,
        },
    )
    assert shared_self_contained.status_code == 400

    bungalow_without_bedrooms = call(
        client, "post", url, org_id,
        {
            "label": "Bad bungalow",
            "unit_type": "house",
            "accommodation_type": "bungalow",
            "bathrooms": 2,
        },
    )
    assert bungalow_without_bedrooms.status_code == 400


def test_accommodation_metadata_can_be_updated_without_replacing_other_unit_fields():
    client, org_id = register()
    prop = make_property(client, org_id).json()
    url = f"/api/v1/properties/{prop['id']}/units/"
    created = call(
        client, "post", url, org_id,
        {"label": "A1", "unit_type": "flat"},
    )
    assert created.status_code == 201, created.content

    updated = call(
        client, "patch", f"/api/v1/units/{created.json()['id']}/", org_id,
        {
            "accommodation_type": "bungalow",
            "unit_type": "house",
            "bedrooms": 2,
            "bathrooms": 2,
        },
    )
    assert updated.status_code == 200, updated.content
    assert updated.json()["label"] == "A1"
    assert updated.json()["accommodation_type"] == "bungalow"
    assert updated.json()["bedrooms"] == 2
