# Cash and bank management API

All endpoints are tenant-scoped and require an authenticated user with the corresponding banking permission.

## Bank accounts

- `GET /api/v1/bank-accounts/` — list cash and bank facilities.
- `GET /api/v1/bank-accounts/balances/` — return each facility's ledger balance in the company base currency, unmatched and matched-not-reconciled statement transaction counts, and draft reconciliation count. Balances include currently posted ledger entries only.
- `POST /api/v1/bank-accounts/` — create a facility. Required: `name`, `kind` (`bank` or `cash`), `currency`, `ledger_account_id`. Bank facilities may also include `bank_name`, `account_name`, and `account_number`.
- `PATCH /api/v1/bank-accounts/{id}/` — update descriptive fields or deactivate.
- `POST /api/v1/bank-accounts/{id}/opening-balance/` — post an opening balance. Required: `amount`, `effective_date` (ISO date), `offset_account_id`. The offset must be an equity or liability account. Zero balances create no journal.

## Transfers

- `POST /api/v1/bank-transfers/` — post a balanced transfer. Required: `source_account_id`, `destination_account_id`, `amount`, `transfer_date`; optional `reference`, `description`. Both facilities must be active, in the same company and same base currency. Cross-currency transfers are not supported yet. Foreign-currency opening balances, statement imports and matching are blocked until exchange-rate and revaluation accounting is implemented; foreign-currency facilities should not be used for posted transactions yet.

## Statement imports and matching

- `POST /api/v1/bank-transactions/import/` — import CSV text using `bank_account_id`, `filename`, and `csv_text`. Set `preview=true` to validate and preview rows without saving them; omit it or set false to import. Required CSV columns: `date` (YYYY-MM-DD) and `amount`; optional: `description`, `reference`, `id`. Positive amounts are deposits; negative amounts are withdrawals. The response reports accepted and rejected rows.
- `GET /api/v1/bank-transactions/` — list statement transactions; optional filters: `bank_account`, `status`.
- `POST /api/v1/bank-transactions/{id}/match/` — match a statement transaction to a posted journal line using `journal_line_id`. Account and signed base-currency amount must agree exactly, and the journal entry must still be posted (reversed entries cannot be matched).

## Reconciliation

- `GET /api/v1/bank-reconciliations/` — list reconciliations.
- `POST /api/v1/bank-reconciliations/` — create a draft with `bank_account_id`, `start_date`, `end_date`, and `statement_closing_balance`.
- `POST /api/v1/bank-reconciliations/{id}/complete/` — complete after every imported transaction in the period is matched and the statement closing balance equals the bank ledger balance. Completion locks the reconciliation's transactions against reuse. Completed date ranges for the same cash/bank facility cannot overlap.

## Permissions

- `banking.account.view`, `banking.account.manage`
- `banking.transfer.manage`
- `banking.statement.import`
- `banking.reconciliation.view`, `banking.reconciliation.manage`

The default Manager and Accountant roles receive management permissions; Auditor receives read-only access.
