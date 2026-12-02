from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from apps.access.models import Role, RoleAssignment
from apps.core.tenancy import organization_context
from apps.inventory.models import (
    InventoryItem, StockLedgerEntry, StockMovement, StockReservation,
    Store, StoreUserAccess, UnitOfMeasure,
)
from apps.inventory.stock_services import (
    available_quantity, create_stock_movement, post_stock_movement,
    reserve_stock, stock_balance,
)


def _inventory_fixture(org, user):
    with organization_context(org.id):
        unit = UnitOfMeasure.objects.create(code="EA", name="Each", dimension="count")
        item = InventoryItem.objects.create(sku="BRICK-01", name="Brick", base_unit=unit)
        store_a = Store.objects.create(code="A", name="Store A")
        store_b = Store.objects.create(code="B", name="Store B")
    return item, store_a, store_b


@pytest.mark.django_db
def test_receipt_issue_and_transfer_create_signed_immutable_ledger(org_a, user_a):
    item, store_a, store_b = _inventory_fixture(org_a, user_a)
    receipt = create_stock_movement(
        org_a, movement_type="receipt", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="receipt-001",
        lines=[{"item": item, "quantity": Decimal("100"), "to_store": store_a}],
    )
    post_stock_movement(receipt, posted_by=user_a)
    assert stock_balance(item, store_a) == Decimal("100.000000")

    transfer = create_stock_movement(
        org_a, movement_type="transfer", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="transfer-001",
        lines=[{"item": item, "quantity": Decimal("25"), "from_store": store_a, "to_store": store_b}],
    )
    post_stock_movement(transfer, posted_by=user_a)
    assert stock_balance(item, store_a) == Decimal("75.000000")
    assert stock_balance(item, store_b) == Decimal("25.000000")
    with organization_context(org_a.id):
        assert StockLedgerEntry.objects.count() == 3
        entry = StockLedgerEntry.objects.first()
        with pytest.raises(ValidationError):
            entry.delete()


@pytest.mark.django_db
def test_issue_cannot_make_stock_negative_and_duplicate_post_is_rejected(org_a, user_a):
    item, store_a, _ = _inventory_fixture(org_a, user_a)
    receipt = create_stock_movement(
        org_a, movement_type="receipt", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="r-002",
        lines=[{"item": item, "quantity": "10", "to_store": store_a}],
    )
    post_stock_movement(receipt, posted_by=user_a)
    issue = create_stock_movement(
        org_a, movement_type="issue", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="i-002",
        lines=[{"item": item, "quantity": "11", "from_store": store_a}],
    )
    with pytest.raises(ValidationError):
        post_stock_movement(issue, posted_by=user_a)
    assert stock_balance(item, store_a) == Decimal("10.000000")
    post_stock_movement(
        create_stock_movement(
            org_a, movement_type="issue", movement_date="2026-12-01",
            created_by=user_a, idempotency_key="i-003",
            lines=[{"item": item, "quantity": "3", "from_store": store_a}],
        ), posted_by=user_a
    )
    with organization_context(org_a.id):
        posted_issue = StockMovement.objects.get(idempotency_key="i-003")
    with pytest.raises(ValidationError):
        post_stock_movement(posted_issue, posted_by=user_a)


@pytest.mark.django_db
def test_reservations_reduce_available_stock_and_prevent_over_issue(org_a, user_a):
    item, store_a, _ = _inventory_fixture(org_a, user_a)
    receipt = create_stock_movement(
        org_a, movement_type="receipt", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="r-003",
        lines=[{"item": item, "quantity": "20", "to_store": store_a}],
    )
    post_stock_movement(receipt, posted_by=user_a)
    reservation = reserve_stock(
        org_a, item=item, store=store_a, quantity="12",
        reference="SITE-REQUEST-1", reserved_by=user_a,
    )
    assert available_quantity(item, store_a) == Decimal("8.000000")
    issue = create_stock_movement(
        org_a, movement_type="issue", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="i-004",
        lines=[{"item": item, "quantity": "9", "from_store": store_a}],
    )
    with pytest.raises(ValidationError):
        post_stock_movement(issue, posted_by=user_a)
    assert reservation.status == StockReservation.Status.ACTIVE


@pytest.mark.django_db
def test_stock_api_is_permission_and_store_scoped(client, org_a, user_a):
    item, store_a, _ = _inventory_fixture(org_a, user_a)
    with organization_context(org_a.id):
        RoleAssignment.objects.create(
            user=user_a,
            role=Role.objects.create(
                name="Stock viewer", permissions=["inventory.stock.view"]
            ),
        )
        StoreUserAccess.objects.create(store=store_a, user=user_a, can_view=True)
    client.force_login(user_a)
    response = client.get(
        "/api/v1/inventory/stock-balances/",
        HTTP_X_ORGANIZATION_ID=str(org_a.id),
    )
    assert response.status_code == 200
    assert response.json() == [{
        "item": str(item.pk), "sku": item.sku, "store": str(store_a.pk),
        "store_code": store_a.code, "on_hand": "0", "reserved": "0", "available": "0",
    }]


@pytest.mark.django_db
def test_stock_count_posts_variance_as_adjustment(org_a, user_a):
    from apps.inventory.stock_services import create_stock_count, post_stock_count

    item, store_a, _ = _inventory_fixture(org_a, user_a)
    receipt = create_stock_movement(
        org_a, movement_type="receipt", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="count-receipt",
        lines=[{"item": item, "quantity": "15", "to_store": store_a}],
    )
    post_stock_movement(receipt, posted_by=user_a)
    count = create_stock_count(
        org_a, store=store_a, count_date="2026-12-01", reference="COUNT-001",
        created_by=user_a, lines=[{"item": item.pk, "counted_quantity": "12"}],
    )
    posted = post_stock_count(count, posted_by=user_a)
    assert posted.status == "posted"
    assert stock_balance(item, store_a) == Decimal("12.000000")
    assert posted.adjustment_movement.status == "posted"


@pytest.mark.django_db
def test_stock_count_rejects_stale_snapshot(org_a, user_a):
    from apps.inventory.stock_services import create_stock_count, post_stock_count

    item, store_a, _ = _inventory_fixture(org_a, user_a)
    count = create_stock_count(
        org_a, store=store_a, count_date="2026-12-01", reference="COUNT-STALE",
        created_by=user_a, lines=[{"item": item.pk, "counted_quantity": "5"}],
    )
    receipt = create_stock_movement(
        org_a, movement_type="receipt", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="count-stale-receipt",
        lines=[{"item": item, "quantity": "3", "to_store": store_a}],
    )
    post_stock_movement(receipt, posted_by=user_a)
    with pytest.raises(ValidationError):
        post_stock_count(count, posted_by=user_a)
    assert count.status == "draft"


@pytest.mark.django_db
def test_multi_line_issue_aggregates_demand_before_posting(org_a, user_a):
    item, store_a, _ = _inventory_fixture(org_a, user_a)
    receipt = create_stock_movement(
        org_a, movement_type="receipt", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="multi-r",
        lines=[{"item": item, "quantity": "10", "to_store": store_a}],
    )
    post_stock_movement(receipt, posted_by=user_a)
    issue = create_stock_movement(
        org_a, movement_type="issue", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="multi-i",
        lines=[
            {"item": item, "quantity": "6", "from_store": store_a},
            {"item": item, "quantity": "6", "from_store": store_a},
        ],
    )
    with pytest.raises(ValidationError):
        post_stock_movement(issue, posted_by=user_a)
    assert stock_balance(item, store_a) == Decimal("10.000000")


@pytest.mark.django_db
def test_idempotency_key_returns_existing_movement(org_a, user_a):
    item, store_a, _ = _inventory_fixture(org_a, user_a)
    first = create_stock_movement(
        org_a, movement_type="receipt", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="same-request",
        lines=[{"item": item, "quantity": "4", "to_store": store_a}],
    )
    repeated = create_stock_movement(
        org_a, movement_type="receipt", movement_date="2026-12-01",
        created_by=user_a, idempotency_key="same-request",
        lines=[{"item": item, "quantity": "999", "to_store": store_a}],
    )
    assert repeated.pk == first.pk
    with organization_context(org_a.id):
        assert repeated.lines.count() == 1
