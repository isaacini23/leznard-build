# Property Renter Portal API

The renter portal is separate from the organization owner's property-management API. Every endpoint below requires an authenticated user who has accepted a one-time portal invitation. The portal selects the organization from that user's active `TenantPortalAccess` record; clients cannot select a tenant contact or override the organization with `X-Organization-ID`.

If a user has portal access to more than one organization, supply `?company=<organization-uuid>`. The value is accepted only when it matches one of the signed-in user's active portal-access records.

All paths are under `/api/v1`.

## Existing portal endpoints

- `POST /portal/accept/` — accept a one-time invitation while signed in.
- `GET /portal/` — renter identity and tenancy summary.
- `GET /portal/rent/` — posted rent charges and current balances.
- `GET /portal/deposit/` — deposit summary for the renter's latest non-draft tenancy.
- `GET /portal/maintenance/` — maintenance requests reported by this renter.
- `POST /portal/maintenance/` — report a repair for a unit the renter currently occupies.

## Added renter read endpoints

### List and inspect tenancies

`GET /portal/tenancies/`

Returns all tenancy records linked to the portal contact, including ended tenancies for historical reference. An empty list means no tenancy has been recorded for this renter.

Example:

```json
[
  {
    "id": "TENANCY_UUID",
    "status": "active",
    "start_date": "2027-01-31",
    "end_date": null,
    "rent_amount": "120000.00",
    "rent_frequency": "monthly",
    "deposit_amount": "120000.00",
    "property": {
      "id": "PROPERTY_UUID",
      "name": "Rent Court",
      "address_line": "12 Example Road",
      "city": "Uyo",
      "state": "Akwa Ibom",
      "country": "NG"
    },
    "unit": {
      "id": "UNIT_UUID",
      "label": "A1",
      "unit_type": "flat",
      "floor": "1",
      "bedrooms": 2,
      "bathrooms": 2,
      "building": null
    }
  }
]
```

`GET /portal/tenancies/{tenancy_id}/` returns one tenancy only if it belongs to the authenticated portal contact. A tenancy belonging to another renter or organization returns 404.

### Rent schedules

`GET /portal/rent-schedules/`

Returns the renter's own rent schedule summaries: next invoice date, billing day, payment terms, active state and tenancy rent terms. It does not expose internal revenue-account configuration. An empty list is returned if no schedules exist.

### Rent invoices

`GET /portal/invoices/`

`GET /portal/invoices/{invoice_id}/`

Returns posted sales invoices linked to this renter's tenancy, including linked late-fee invoices. Draft invoices and invoices issued to other contacts are not exposed. Each invoice includes its dates, currency, totals, posted payment allocations, outstanding amount and line descriptions.

Example:

```json
{
  "id": "INVOICE_UUID",
  "number": "RENT-0001",
  "document_date": "2027-01-31",
  "due_date": "2027-02-05",
  "status": "posted",
  "currency": "NGN",
  "subtotal": "120000.0000",
  "tax_total": "0.0000",
  "total": "120000.0000",
  "amount_paid": "20000.0000",
  "amount_due": "100000.0000",
  "lines": [
    {
      "description": "Rent",
      "quantity": "1.0000",
      "unit_price": "120000.0000",
      "discount_amount": "0.0000",
      "tax_amount": "0.0000",
      "line_total": "120000.0000"
    }
  ]
}
```

### Payment history and receipts

`GET /portal/payments/`

`GET /portal/receipts/`

Both routes return the renter's own posted customer receipts that have allocations to their tenancy rent invoices. The response includes payment date, reference, method, amount and rent invoice allocations. Unposted payments and receipts for other renters are excluded.

The existing `Payment` record is the accounting receipt record. The current data model does not provide a separate downloadable or printable receipt document; these endpoints therefore return receipt data, not a PDF.

## Security behavior

- The portal identity comes from the signed-in user's active `TenantPortalAccess`, never a client-supplied user/contact/tenant ID.
- The organization context comes from that access record. A supplied company query parameter can only select among the user's own active portal accesses.
- All company-owned lookups run inside `organization_context`, preserving PostgreSQL tenant isolation.
- Tenancy and invoice detail queries are additionally filtered by the portal contact. Non-owned IDs return 404.
- Payment history is limited to posted customer receipts allocated to invoices belonging to the portal contact's tenancies.
- The portal grants no organization membership, landlord, property manager or accountant permissions. Existing organization endpoints remain unavailable to portal-only users.
- Missing portal access is forbidden (403). Unauthenticated requests are rejected by the existing authentication stack (401 or 403 depending on the configured authenticator).

## Unsupported capabilities and data boundaries

- **Tenancy documents:** `PropertyDocument` is attached to a property or unit, not a tenancy or tenant. It does not record which renter is entitled to see a document, and property-level files may include ownership/title/insurance documents or agreements for previous tenants. The portal intentionally does not expose these files until tenancy-specific document ownership/visibility is modeled.
- **Downloadable receipts:** payments are recorded and posted in the existing payment ledger, but there is no separate receipt file/PDF model or generation endpoint.
- **Online payment initiation:** this API is read-only for rent schedules, invoices and payment history. It does not accept payments or change accounting records.
- **Non-rent sales invoices:** this portal invoice feed is limited to invoices linked to the renter's tenancy (including its late-fee invoices), rather than unrelated sales documents for the same contact.

No new tenancy, invoice, payment or receipt models are introduced.
