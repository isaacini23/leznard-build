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

Store types are central, project_site, transit and other. This batch deliberately does not add a foreign key to the construction Project model. A project-site store can be classified now and linked to a structured project site in a later batch.

Store locations represent shelves, racks, bins or other internal positions. Location codes are unique within a store. The store ID is supplied by the nested URL, not the request body. Store access creation similarly supplies the user ID and access flags; the store is taken from the URL.

StoreUserAccess grants a specific active organisation member view access and, optionally, permission to manage locations for one store. Location management also requires the corresponding organisation permission. An access row cannot grant location management without view access.

## Data and workflow boundaries

This batch creates only catalogue, measurement units/conversions, stores, locations and store access. It does not create stock balances, stock movements, reservations, purchase orders, goods receipts, material requests, issues, returns, transfers, stock counts, valuation, accounting entries or BOQ material consumption.

Store and location records do not represent quantities on hand. Creating a store, item or unit conversion has no accounting effect.
