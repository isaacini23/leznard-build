# Construction materials and site stores API

This workflow connects the existing construction sites to the inventory stock ledger. It records physical material quantities issued to and returned from a project site. It does **not** calculate material costs, post accounting journals, or replace purchase bills and goods-received notes.

All endpoints require authentication and the active organisation header.

## Site stores

A project site may have multiple linked stores. A project-site store can be assigned to only one site. One active assignment may be marked as the site's default store.

- `GET /api/v1/sites/` — list sites visible to the current user, including Site Managers' assigned sites.
- `GET /api/v1/project-sites/{site_id}/stores/` — list stores linked to a site.
- `POST /api/v1/project-sites/{site_id}/stores/` — link an active inventory store of type `project_site`.

Example request:

```json
{
  "store": "STORE-UUID",
  "is_default": true
}
```

Linking stores requires `construction.site_store.manage`.

## Material request lifecycle

1. A site manager creates a draft request against one of the site's linked stores.
2. The site manager submits the request.
3. An authorised manager approves or rejects it. Approval may reduce quantities line by line; omitted approval quantities default to the requested quantities.
4. An authorised store keeper fulfils approved quantities, fully or partially. Each fulfilment creates and posts an inventory **issue** from the selected site store.
5. Materials that are physically returned are recorded against the original request. Each return creates and posts an inventory **receipt** back into the same site store.
Site-store replenishment from a central warehouse remains an ordinary inventory transfer; this workflow issues only from the selected linked site store and does not automatically transfer stock from a central store.

Endpoints:

- `GET /api/v1/project-sites/{site_id}/material-requests/` — list requests for an accessible site.
- `POST /api/v1/project-sites/{site_id}/material-requests/` — create a draft request.
- `GET /api/v1/material-requests/` — store-keeper queue, restricted to stores the user can access.
- `GET /api/v1/material-requests/{id}/` — request detail.
- `PATCH /api/v1/material-requests/{id}/` — edit a draft request; submitted requests are locked.
- `POST /api/v1/material-requests/{id}/submit/` — submit a draft request.
- `POST /api/v1/material-requests/{id}/approve/` — approve a submitted request.
- `POST /api/v1/material-requests/{id}/reject/` — reject a submitted request.
- `GET /api/v1/material-requests/{id}/fulfil/` — list posted fulfilment history.
- `POST /api/v1/material-requests/{id}/fulfil/` — issue approved materials.
- `GET /api/v1/material-requests/{id}/returns/` — list posted return history.
- `POST /api/v1/material-requests/{id}/returns/` — receive returned materials.

Create request example:

```json
{
  "store": "STORE-UUID",
  "request_date": "2026-12-02",
  "required_date": "2026-12-04",
  "notes": "Materials for the north wing",
  "lines": [
    {
      "item": "INVENTORY-ITEM-UUID",
      "boq_item": "BOQ-ITEM-UUID",
      "requested_quantity": "150.000000"
    }
  ]
}
```

Approval example:

```json
{
  "lines": [
    {
      "id": "REQUEST-LINE-UUID",
      "approved_quantity": "120.000000"
    }
  ],
  "notes": "Approved quantity adjusted to current site programme"
}
```

Fulfilment and return requests both require a client-generated idempotency key. Repeating the same key for the same request returns the original posted record instead of creating a second stock movement.

```json
{
  "idempotency_key": "site-req-001-issue-01",
  "fulfilment_date": "2026-12-02",
  "reference": "ISSUE-NORTH-001",
  "lines": [
    {
      "request_line": "REQUEST-LINE-UUID",
      "quantity": "80.000000"
    }
  ]
}
```

A return uses the same line structure with `return_date` instead of `fulfilment_date`.

Request and movement quantities are recorded in each inventory item's base unit. This workflow does not apply unit conversions automatically; convert quantities before submitting the request if the site uses another unit.

## Quantity meanings

Every request line reports:

- `requested_quantity`: quantity requested by the site.
- `approved_quantity`: quantity authorised for issue.
- `issued_quantity`: total quantity in posted stock issues.
- `returned_quantity`: total quantity in posted stock receipts against this request.
- `outstanding_quantity`: requested quantity not yet issued (`requested - issued`).
- `net_issued_quantity`: total quantity issued to the site less recorded returns (`issued - returned`). This is net material released to the site; it does not separately identify quantities installed, consumed, wasted or still physically stored.

Returns do not increase the outstanding request quantity. A returned quantity is a separate physical stock event.

## Permissions

- `construction.site_store.manage`: link project-site stores.
- `construction.material_request.view`: view requests and store queues.
- `construction.material_request.create`: create and submit requests.
- `construction.material_request.approve`: approve or reject submitted requests.
- `construction.material_request.fulfil`: fulfil approved requests.
- `construction.material_return.create`: record returns against an accessible assigned site.

The Site Manager role receives site-scoped request creation and return permissions, but no accounting permissions. The Store Keeper role receives stock issue and return permissions, restricted by store access. Managers can manage the full workflow. Accountants and Auditors receive read-only request visibility.

## Integrity and scope

- Request, approval, fulfilment and return records are organisation-scoped.
- A BOQ link must belong to the project that owns the selected site.
- A request must use a store actively linked to its site.
- Fulfilments cannot exceed approved quantities.
- Returns cannot exceed the quantity previously issued and not yet returned.
- The existing stock service checks available stock and posts immutable ledger entries.
- Each fulfilment/return and its stock movement are committed atomically.
- Duplicate idempotency keys cannot create duplicate issues or receipts.
- No posted stock movement or ledger entry is edited in place.

This batch tracks quantities and project/BOQ attribution only. Inventory valuation, project material cost recognition, purchase-order/GRN integration, labour, equipment and civil-engineering quality workflows remain separate future work.
