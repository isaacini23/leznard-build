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

Not included yet: site diaries, daily labour records and equipment logs.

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
