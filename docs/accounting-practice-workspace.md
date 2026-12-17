# Accounting practice workspace integration

The dedicated route at `/accounting-practice` is the operational accounting-firm workspace. It uses the existing authenticated session and the selected firm organization context; it does not create demo clients or copy client ledger data into the firm tenant.

## Client relationships and access

- `GET /me/` discovers the user's firm memberships and effective firm permissions.
- `GET /accountant-invitations/list/` supplies accepted client organizations, invitation states and each client's current grant status.
- `POST /accountant-invitations/` creates owner-approved invitations.
- `POST /accountant-invitations/{id}/revoke/` revokes pending invitations.
- Client workspace requests pass the accepted client organization ID through `X-Organization-ID`. The backend tenant middleware validates the active accountant grant and the effective permissions for every request.

Only invitations with an active client grant can be opened. The workspace first requests `/me/` in the client context, then loads only modules allowed by that response. API errors are isolated by module so a grant limited to journals, for example, does not prevent the firm from viewing journals merely because reports were not granted.

## Accounting operations

The client workspace uses existing client-tenant APIs:

- `GET /accounts/?active=true` — chart of accounts.
- `GET /journals/?page_size=100` — journal register.
- `POST /journals/{id}/post/` — post an eligible draft journal; the API remains authoritative for posting permission, period and balancing rules.
- `GET /reports/trial-balance/` — trial balance.
- `GET /reports/account-balances/` — account balances.
- `GET /reports/balance-sheet/` — balance sheet.
- `GET /reports/income-statement/` — year-to-date income statement.
- `GET /reports/cash-flow/` — year-to-date indirect cash-flow statement.

The firm-level review queue is assembled by querying draft journals separately for each active client grant. Client names and draft records are never combined into a synthetic firm ledger. A failed or denied client query is omitted rather than exposing data from another tenant.

## Practice team and current backend boundary

The Practice Team tab reads `GET /organization-members/` in the firm organization context and displays the firm's current members, role names and membership states. This endpoint requires `access.role.manage`; users without that permission receive an explicit access message.

The current backend has no firm-owned client-to-staff assignment model or assignment API. This change intentionally does not fabricate assignments, alter client-company memberships, or grant firm administrators the ability to manage client roles. A proper assignment feature needs a separately reviewed tenant-owned model, migration, API permissions and tests that validate both active client grants and active firm membership.

## Security and validation notes

- No accounting models, posting services, report calculations, migrations or client-company records are changed by this frontend integration.
- The backend's `X-Organization-ID` tenant middleware and PostgreSQL RLS remain the source of truth.
- The UI checks effective client permissions before requesting each accounting module; the backend still enforces every request.
- Client journal posting uses the existing posting endpoint and existing accounting engine.
- Review queue items are drafts only. No automatic posting, approval or cross-client aggregation is performed.
- Team listing is read-only. Client assignment is explicitly not implemented until its backend contract is designed and tested.
