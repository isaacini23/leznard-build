# Inventory Foundation API

Base path: /api/v1/inventory/

All endpoints require an authenticated session and an active organisation selected through the existing X-Organization-ID request header. All records are tenant-scoped. UUIDs are identifiers, not authorization: related objects are validated against the active organisation.

## Permissions

| Permission | Access |
|---|---|
| inventory.category.view / manage | List/read and create/update categories |
| inventory.item.view / manage | List/read and create/update catalogue items |
| inventory.unit.view / manage | List/read and create/update units |
| inventory.unit_conversion.view / manage | List/read and create/update conversions |
| inventory.store.view / manage | List/read and create/update stores |
| inventory.store_location.view / manage | List/read and create/update store locations |
| inventory.store_access.view / manage | View or administer store user assignments |

Default roles:
- Administrator: all permissions.
- Manager: full inventory foundation management.
- Accountant and Auditor: read-only inventory foundation permissions.
- Other default roles receive no inventory foundation permissions.

Store list/detail and location endpoints additionally require a StoreUserAccess grant with can_view for the selected store, unless the user has organisation-wide inventory.store.manage. Creating or updating locations requires inventory.store_location.manage and either inventory.store.manage or a store assignment with can_manage_locations. Store access assignments can only be managed by users with inventory.store_access.manage.

## Catalogue

| Method | Endpoint | Permission |
|---|---|---|
| GET, POST | /categories/ | category.view / category.manage |
| GET, PATCH | /categories/{id}/ | category.view / category.manage |
| GET, POST | /items/ | item.view / item.manage |
| GET, PATCH | /items/{id}/ | item.view / item.manage |
| GET, POST | /units/ | unit.view / unit.manage |
| GET, PATCH | /units/{id}/ | unit.view / unit.manage |
| GET, POST | /unit-conversions/ | unit_conversion.view / unit_conversion.manage |
| GET, PATCH | /unit-conversions/{id}/ | unit_conversion.view / unit_conversion.manage |

Categories support parent-child hierarchies. Names and codes are unique within an organisation. Item SKUs and unit codes are also organisation-unique. An item's base unit and optional category must belong to the active organisation.

Unit conversion factor means the number of destination units equivalent to one source unit. Factors must be positive, source and destination dimensions must match, and only one direction of a unit pair may be stored. The inverse conversion is derived by consumers. Unit precision is limited to 0–6 decimal places.

No implicit packaging conversion is made. In particular, no assumption is made that a bag has a universal mass. Item-specific packaging conversions are deferred to a later inventory batch.

## Stores and locations

| Method | Endpoint | Permission |
|---|---|---|
| GET, POST | /stores/ | store.view / store.manage |
| GET, PATCH | /stores/{id}/ | store.view / store.manage |
| GET, POST | /stores/{store_id}/locations/ | store_location.view / store_location.manage |
| GET, PATCH | /store-locations/{id}/ | store_location.view / store_location.manage |
| GET, POST | /stores/{store_id}/access/ | store_access.view / store_access.manage |
| PATCH, DELETE | /store-access/{id}/ | store_access.manage |

Store types are central, project_site, transit and other. Project-site stores can be linked to a structured construction ProjectSite through the construction materials workflow; each store can be assigned to one site, and a site can have multiple stores.

Store locations represent shelves, racks, bins or other internal positions. Location codes are unique within a store. The store ID is supplied by the nested URL, not the request body. Store access creation similarly supplies the user ID and access flags; the store is taken from the URL.

StoreUserAccess grants a specific active organisation member view access and, optionally, permission to manage locations for one store. Location management also requires the corresponding organisation permission. An access row cannot grant location management without view access.

## Data and workflow boundaries

This batch creates only catalogue, measurement units/conversions, stores, locations and store access. It does not create stock balances, stock movements, reservations, purchase orders, goods receipts, material requests, issues, returns, transfers, stock counts, valuation, accounting entries or BOQ material consumption.

Store and location records do not represent quantities on hand. Creating a store, item or unit conversion has no accounting effect.


## Stock ledger and reservations (Batch 2)

All operational endpoints require an authenticated session, an active organisation and the corresponding inventory permission. Store access is checked in addition to organisation permissions. Balances are calculated from posted ledger events; draft movements do not affect on-hand quantities.

| Method | Endpoint | Permission |
|---|---|---|
| GET, POST | /stock-movements/ | stock.view / stock.movement.manage |
| GET | /stock-movements/{id}/ | stock.view |
| POST | /stock-movements/{id}/post/ | stock.movement.manage |
| GET | /stock-balances/ | stock.view |
| GET | /stock-ledger/ | stock.view |
| GET, POST | /reservations/ | stock.view / stock.reservation.manage |
| POST | /reservations/{id}/release/ | stock.reservation.manage |

### Movement types

- Receipt: increases one destination store.
- Issue: decreases one source store, and is rejected if it would consume reserved stock or create a negative balance.
- Transfer: decreases the source and increases the destination in one database transaction.
- Adjustment: records a reasoned increase or decrease at one store.

Movement creation requires a caller-supplied idempotency key unique within the organisation. Reusing a key returns the existing movement rather than creating a duplicate. Only draft movements can be posted. Posting locks affected stores in stable order, validates available stock and writes signed ledger events atomically. A failed posting leaves no partial ledger entries.

Posted ledger entries are append-only through the model API. Corrections must be made with a new compensating movement; posted movement records cannot be posted a second time.

### Balances and reservations

GET /stock-balances/ optionally accepts item and store UUID filters. It returns on-hand, reserved and available quantities. GET /stock-ledger/ optionally accepts the same filters and returns the movement history visible to the user.

Reservations reduce available stock without changing on-hand stock. They can be released once; released, fulfilled or cancelled reservations are no longer counted as active. Reservation creation and movement posting serialize on the store row to protect concurrent availability checks.

Quantities in this batch are stored in the inventory item's base unit. Automatic unit conversion, lot/serial allocation, stock counts, costing/valuation, purchase receipt integration, accounting journals and construction BOQ consumption are deferred.


### Stock counts

| Method | Endpoint | Permission |
|---|---|---|
| GET, POST | /stock-counts/ | stock.view / stock.movement.manage |
| POST | /stock-counts/{id}/post/ | stock.movement.manage |

A stock count snapshots the system quantity for each item when the count is created. Posting rejects stale counts if stock changed after the snapshot. Count variances are posted as ordinary, reasoned adjustment movements through the same ledger and stock-availability controls. A count with no variance can be posted without creating an adjustment movement. Posted counts and their lines are not editable through the API.


## Construction site material requests

The follow-up construction workflow now links project-site stores to sites and supports approved material requests, posted stock issues, and posted return receipts. See [Construction Materials API](construction-materials.md) for the request lifecycle, role permissions, quantity definitions and endpoint examples. This integration records physical quantities and BOQ attribution; it does not yet add inventory valuation or accounting journals.
