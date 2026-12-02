# API pagination

Collection endpoints use page-number pagination with a consistent response envelope:

```json
{
  "count": 42,
  "next": "https://api.example.test/api/v1/sales-invoices/?page=2",
  "previous": null,
  "results": []
}
```

- The default page size is 25 records.
- Pass `page_size` to request a different page size.
- The maximum accepted page size is 100; larger positive values are capped at 100.
- `page` selects the page number.
- Non-integer and non-positive `page_size` values return HTTP 400.
- Existing endpoint filters and ordering are applied to the tenant-scoped queryset before pagination.
- `count` reflects the filtered records visible in the active organization, not records in other organizations.

Pagination is enabled for sales invoices, purchase bills, payments and the dedicated per-payment allocations endpoint (allocations also remain nested in payment detail/list payloads), journals, bank accounts, bank transactions, bank reconciliations, inventory catalogue lists, stores, stock movements, stock ledger entries, reservations, stock counts, properties, units, tenancies, and construction projects.

The contacts endpoint continues to use its existing `ContactPagination` class, now inheriting the shared pagination implementation rather than maintaining duplicate settings.

Example:

```http
GET /api/v1/sales-invoices/?status=posted&page=2&page_size=50
GET /api/v1/payments/<payment_id>/allocations/?page=1&page_size=25
```
