# Construction projects

Everything is a normal sales invoice, purchase bill or payment underneath, so the ledger, periods and audit rules apply as usual. Projects only link those documents together so a project can be costed.

Permissions: `construction.project.view` to read, `construction.project.manage` to edit projects, budgets, variations, subcontracts and to charge bills to a project, `construction.payment.record` for money actions (progress invoices, certifying, paying claims, releasing retention). Manager has all three; Accountant has view and record; Auditor has view.

## Projects and budgets
- `GET/POST /api/v1/projects/` `{code, name, client (needs Customer role), contract_value, status?, start_date?, end_date?, site_address?}`; `GET/PATCH /projects/{id}/`. Codes are unique per company. Nothing is deleted.
- `GET/POST /projects/{id}/budget/` `{cost_type (labour, materials, subcontractors, equipment, overhead, other), description, budget_amount}`; `PATCH /budget-lines/{id}/`.
- `GET/POST /projects/{id}/variations/` `{description, amount}` (negative for an omission); `POST /variations/{id}/approve|reject/`. Approved variations change the contract value.

## Costs
`GET/POST /projects/{id}/costs/` `{purchase_bill, budget_line?}` charges an existing purchase bill to the project. A bill can belong to one project. Only posted bills count as actual cost to date (excluding input tax). Linked draft bills appear separately as pending costs and reduce the budget remaining, but do not affect actual cost or profit until posted. A bill is counted once through its project-cost link, including bills created when subcontract claims are certified.

## Billing the client
`GET/POST /projects/{id}/invoices/` `{amount, description?, invoice_date?, due_days?, revenue_account?, post? (default true)}` creates a progress invoice to the client. The total billed can never exceed the contract value including approved variations. Draft invoices reserve contract capacity but are not included in actual `billed_to_date`; the summary reports them separately as `draft_billing`, includes them in `billing_committed_to_date`, and calculates `left_to_bill` after those commitments. Receipts use the normal payments API.

## Subcontractors, claims and retention
- `GET/POST /projects/{id}/subcontracts/` `{subcontractor (needs Subcontractor role), description, contract_sum, retention_percent (default 5), budget_line?}`; `GET/PATCH /subcontracts/{id}/`.
- `GET/POST /subcontracts/{id}/claims/` `{gross_amount, claim_date?, description?}`: retention is calculated automatically; claims cannot exceed the contract sum.
- `POST /claims/{id}/certify/` `{expense_account?, due_days?, post? (default true)}` creates the purchase bill for the gross value, charged to the project and its budget line (the subcontractor needs the Supplier role so they can be paid).
- `POST /claims/{id}/pay/` `{account, amount?}` pays the net (gross minus retention). `POST /claims/{id}/release-retention/` `{account, amount?}` pays held retention, only after the net is paid. Retention is simply the part of the bill left unpaid, so accounts payable always shows exactly what is held. `POST /claims/{id}/cancel/` cancels a draft claim.

## Report
`GET /projects/{id}/summary/`: contract (original, approved variations, current value, billed, left to bill, received, client owes), costs (budget, actual and pending costs, remaining, active subcontract value, claims to date, remaining subcontract commitment and retention held), profit (to date and expected margin) and every budget line with actual, pending, remaining, percent used, over-budget and over-committed flags.

Not included yet: daily labour records and equipment allocation/logs.

## Manager posting
Managers can now post sales invoices, purchase bills and payments (`sales.invoice.post`, `purchases.bill.post`, `payments.payment.post`), so a business with no accountant is never blocked by drafts. Accountants keep these and remain optional.

## Client retention, bill of quantities and valuations

**Client retention.** Set `client_retention_percent` on a project (0–100). Every progress invoice
copies it (override per invoice with `retention_percent`). The invoice is posted at its full value;
the client pays the net, and the retention stays as the unpaid balance until released.
`client_owes` in the summary excludes retention; `retention_held_by_client` shows it.

- `POST /project-invoices/<id>/receive/` `{account, amount?, payment_date?}`: record the client's
  payment (default: everything due now, capped at total less retention held). Needs `construction.payment.record`.
- `POST /project-invoices/<id>/release-retention/` `{account, amount?, payment_date?}`: record
  retention released by the client; only after the net is received.

**Bill of quantities.**
- `GET /projects/<id>/boq/`: items plus `summary` (total, work done, percent complete, difference from contract).
- `POST /projects/<id>/boq/`: one item, or `{"items": [...]}` / a list for a whole bill
  (`section`, `item_no` unique per project, `description`, `unit`, `quantity`, `rate`).
- `PATCH /boq-items/<id>/`, `DELETE`: rate/unit are locked, and delete is blocked, once work is valued.

**Valuations.**
- `POST /projects/<id>/valuations/` `{measurements: {item_id: quantity_done_to_date} | [{item, quantity_done_to_date}], valuation_date?, retention_percent?}`.
  Quantities are cumulative, cannot decrease or exceed the bill. Work done to date less what is already
  billed becomes a progress invoice (with retention). `GET` lists valuations.


## Billing and cost reporting rules

- `billed_to_date` and profit-to-date use posted project invoices only. Draft progress invoices are shown as `draft_billing`; they reserve contract capacity and are included in `billing_committed_to_date`, so users cannot create overlapping draft invoices that exceed the contract.
- `cost_to_date` includes each linked posted purchase bill once. Draft linked bills are reported in `pending_costs` (and per-budget-line `pending`) and reduce available budget, but are not actual expenses.
- `subcontracts_committed` is the full value of active subcontract agreements. `subcontracts_claimed` is the value of non-cancelled claims against them; `subcontracts_remaining_commitment` is the unclaimed balance. Certified claims already create a linked purchase bill, so their posted amount is included in actual costs and must not be added to actual costs a second time.


## Project sites

A project may contain multiple physical sites. Site codes are unique within a project.

- `GET/POST /api/v1/projects/{project_id}/sites/`: list or create a site. Create payload: `{site_code, name, address?, location_description?, site_type? (building, road, bridge, drainage, infrastructure, other), site_manager?, start_date?, expected_completion_date?, status?}`.
- `GET/PATCH /api/v1/project-sites/{site_id}/`: retrieve or update a site. The project relationship is fixed after creation.
- Site managers must be active members of the same organisation. Site start and expected completion dates are validated.
- Site managers see only sites assigned to them. Managers can manage all sites; accountants and auditors receive read-only visibility. The project itself remains the existing `Project` record.

Permissions: `construction.site.view` reads sites, `construction.site.view_all` grants organisation-wide read visibility, and `construction.site.manage` creates and edits sites. Manager has full site permissions. Accountant and Auditor have read-only organisation-wide access. Site Manager has assigned-site read access only and receives no accounting permissions.

## Daily site reports and diary entries

- `GET/POST /api/v1/project-sites/{site_id}/daily-reports/`: list or prepare a daily report. One report per site and date is enforced by a database unique constraint.
- `GET/PATCH /api/v1/daily-reports/{report_id}/`: retrieve or edit a draft report. Payload fields include `report_date`, `weather`, `working_conditions`, `workers_on_site`, `work_activities`, `work_progress`, `quantities_completed`, `materials_received`, `materials_used`, `equipment_present`, `delays_and_reasons`, `site_instructions`, `safety_observations`, `safety_incidents` and `general_remarks`. Materials and equipment fields are descriptive records only; they do not create inventory transactions, stock balances or equipment allocations.
- `POST /api/v1/daily-reports/{report_id}/submit/`: submit a draft. The API records `submitted_by` and `submitted_at`.
- `POST /api/v1/daily-reports/{report_id}/approve/`: approve a submitted report. The API records `approved_by` and `approved_at`.
- `GET/POST /api/v1/daily-reports/{report_id}/entries/`: list or add structured entries while the report is a draft. Entry types: `work_performed`, `delay`, `instruction`, `safety_observation`, `visitor_inspection`, `other`. Each entry supports description, optional time, responsible organisation member and notes.
- Submitted and approved reports, including their entries, cannot be silently edited. A correction is requested through `POST /api/v1/daily-reports/{report_id}/corrections/` with `{reason, proposed_changes}`. Only report content fields can be corrected.
- `GET /api/v1/daily-reports/{report_id}/corrections/` lists the correction history. `POST /api/v1/diary-corrections/{correction_id}/apply/` applies a pending correction and stores before/after snapshots, requester, decision maker and timestamps. `POST /api/v1/diary-corrections/{correction_id}/reject/` records a rejection.

Permissions: `construction.diary.view` reads diaries; `construction.diary.view_all` grants organisation-wide read visibility; `construction.diary.prepare` creates and edits draft reports and entries; `construction.diary.submit` submits; `construction.diary.approve` approves; and `construction.diary.correct` requests/applies/rejects audited corrections. Manager has all permissions. Accountant and Auditor have read-only access. Site Manager can prepare and submit reports only for assigned sites and cannot approve or correct reports. All endpoints require authentication and enforce tenant and assigned-site scoping.

Safety notes and incidents are recorded as diary observations only. This batch does not add a separate safety incident workflow, workforce/payroll module, equipment allocation, scheduling, stock movements, or accounting integrations.


## Engineering project structure (Batch 1)

Engineering structures extend the existing project, site and BOQ records. They are optional: building projects can use WBS, work packages, engineering locations and controlled units without creating a road alignment.

- `GET/POST /api/v1/projects/{project_id}/wbs/`: create/list hierarchical WBS nodes with `code`, `name`, optional `parent`, `description`, `sequence` and `is_active`. `PATCH /api/v1/wbs-items/{id}/` updates a node. Parent nodes must be in the same project and cycles are rejected.
- `GET/POST /api/v1/projects/{project_id}/work-packages/`: create/list packages with `code`, `name`, optional `site`, `wbs_item`, `parent`, status and dates. `PATCH /api/v1/work-packages/{id}/` updates a package. Site, WBS and parent references must belong to the same project.
- `GET/POST /api/v1/projects/{project_id}/road-alignments/`: optional road alignment with `site`, `code`, `name`, `start_chainage_m`, `end_chainage_m` and description. Chainage is stored as metres from the project datum and must be a positive range.
- `GET/POST /api/v1/road-alignments/{alignment_id}/sections/`: add sections within an alignment. Section start/end chainage must be inside the alignment and sections on one alignment cannot overlap. Optional station references use `12+345` or `12+345.250` and must numerically match the corresponding metre value.
- `GET/POST /api/v1/projects/{project_id}/engineering-locations/`: create/list a flexible parent-child location hierarchy for building blocks, floors, rooms, structures, road sections or chainage ranges. Site, parent, alignment and section references must belong to the same project; chainage bounds must be supplied together.
- `GET/POST /api/v1/units-of-measure/`: tenant-controlled unit catalogue with code, name, dimension, precision and active status. Existing BOQ `unit` text remains backward compatible. New BOQ lines may additionally reference `unit_of_measure`; its code must match the BOQ unit. BOQ lines can optionally link `work_breakdown_item` and `work_package`, each constrained to the same project.
- `PATCH /api/v1/units-of-measure/{id}/`, `PATCH /api/v1/road-alignments/{id}/`, `PATCH /api/v1/road-sections/{id}/` and `PATCH /api/v1/engineering-locations/{id}/` update the respective records.

Permissions: `construction.engineering.structure.view` is granted to Manager, Accountant and Auditor; `construction.engineering.structure.manage` is granted to Manager. These permissions do not grant accounting or payment capabilities. All records inherit the tenant model and PostgreSQL RLS registration automatically discovers the new tables.


## Construction materials and site stores

Project-site material requests, approvals, posted stock issues and returns are documented in [Construction Materials API](construction-materials.md). The workflow reuses the inventory stock ledger and records quantities against a project site and optional BOQ item; it does not yet create accounting costs or journal entries.
