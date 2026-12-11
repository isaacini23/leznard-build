# Maintenance requests

Repair tickets for a property or one unit. Requests are never deleted: they are completed or cancelled.

- `GET /api/v1/maintenance/` (`properties.maintenance.view`): filters `property`, `unit`, `status`, `priority`, `category`, `assigned_to`, `reported_from=YYYY-MM-DD`, `reported_to=YYYY-MM-DD`, `active=1` (open and in progress). Invalid status, priority or date filters return 400; `reported_from` cannot be later than `reported_to`.
- `POST /api/v1/maintenance/` (`properties.maintenance.manage`): `property`, `title` required; optional `unit` (must belong to the property), `reported_by` (any contact), `assigned_to` (must be a contractor, subcontractor or supplier), `category`, `priority`, `description`, `reported_date` (default today), `scheduled_date`, `estimated_cost`.
- `GET/PATCH /api/v1/maintenance/{id}/`: edit while open or in progress.
- `POST /api/v1/maintenance/{id}/start/` `{scheduled_date?}`; `POST .../complete/` `{completed_date?, actual_cost?, resolution_notes?}`; `POST .../cancel/` `{reason?}`.

Costs are recorded on the request only; posting repair costs to the ledger (through a purchase bill) is a later step.
Built-in roles: Manager and Property officer can manage; Employee, Accountant and Auditor can view.

## Billing a completed job

`POST /api/v1/maintenance/{id}/bill/` `{bill_date?, post?}` turns the actual cost of a completed job into a purchase bill from the assigned contractor, charged to Repairs and maintenance and tagged to the property (so it appears in property profitability). The contractor needs the Supplier role so the bill can be paid; a job can be billed once. `post: true` also posts it to the ledger and needs `purchases.bill.post`; otherwise it stays a draft.


## Property-manager workflow

The manager endpoints operate on the existing maintenance request records created by staff or through the renter portal. All lookups are scoped to the active organization and use the existing `properties.maintenance.view` / `properties.maintenance.manage` permissions.

- `GET /api/v1/maintenance/{id}/history/` (`properties.maintenance.manage`): returns the private activity trail, including status and priority changes, assignment changes, request updates and internal notes.
- `POST /api/v1/maintenance/{id}/notes/` (`properties.maintenance.manage`): body `{"note":"Called the electrician; awaiting estimate."}`; creates a private internal note (maximum 5,000 characters).
- `PATCH /api/v1/maintenance/{id}/`: supports existing request fields, including `assigned_to` and `priority`; changes are audited. The existing assignment target is a same-organization contractor, subcontractor or supplier contact, not an employee user.
- Existing `POST /start/`, `/complete/` and `/cancel/` actions remain the validated status workflow: open → in progress → completed, or open/in progress → cancelled. Completed and cancelled requests cannot be edited or transitioned again.

Internal notes, activity rows and cancellation reasons are not included in `GET /api/v1/portal/maintenance/`. Cancellation reasons are recorded in the private activity history. The existing `resolution_notes` field remains the renter-visible completion/resolution summary; it must not be used for confidential staff commentary. Employee-user assignment is not supported by the existing maintenance schema; `assigned_to` continues to identify an external contractor/supplier contact.
