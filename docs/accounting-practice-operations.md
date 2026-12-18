# Accounting practice operations

The dedicated route at `/accounting-practice` is the operational accounting-firm workspace. Firm data, client ledgers, client grants, staff assignments and review records remain in their respective organization tenants.

## Staff membership and roles

The existing organization membership APIs are reused:

- `GET /organization-members/` — list firm members and their role assignments.
- `PATCH /organization-members/{membership_id}/` — update a member's role or active/suspended status.
- `GET /roles/` — list roles the current firm administrator may assign.
- `GET /invitations/` and `POST /invitations/` — list and create staff invitations.
- `POST /invitations/accept/` — accept a staff invitation.

The frontend does not create a parallel staff identity system. Role changes continue to use the existing organization member API, including its protection against assigning a role with more permissions than the actor holds.

## Client-to-staff assignments

A firm-owned `AccountingPracticeAssignment` records the relationship between one firm member and one client organization. The client organization remains a reference only; no client accounting records are copied into the firm tenant.

- `GET /accounting-practice/assignments/` — list assignments. Staff with assignment-view permission see their own assignments; practice managers can view the firm's assignments.
- `POST /accounting-practice/assignments/` — create or reactivate an assignment with an explicit permission list.
- `PATCH /accounting-practice/assignments/{id}/` — update its permission scope or revoke/reactivate it.

An active assignment is valid only when:
- the firm is registered as an accounting firm;
- the staff member has active membership and a firm role;
- the client has an active owner-approved grant to the firm;
- every assigned permission is included in the client's approved grant; and
- every assigned permission is also included in the staff member's firm role (unless the firm role is the administrator wildcard).

Effective client permissions are the intersection of the client's active grant, the staff member's firm role and the active assignment. Firm administrators and the designated Manager role have firm-wide client access; ordinary staff require an explicit assignment. The client grant remains the client's authority and can never be widened by a firm assignment.

## Journal review workflow

Review records are stored in the firm's tenant and reference a client journal by ID. They do not duplicate or mutate the journal.

- `GET /accounting-practice/reviews/` — list review tasks. Reviewers see tasks assigned to them; managers can see all firm tasks.
- `POST /accounting-practice/reviews/` — assign an existing client draft journal to an active firm member with review permission and active client journal-view access.
- `PATCH /accounting-practice/reviews/{id}/` — add review notes and move through the supported states.

Transitions are `pending -> in_review -> approved|rejected`; rejected items may return to `in_review`. Only the assigned reviewer or a practice manager can update a task. An approved review is a recorded review decision only: it does not post the client journal. Posting remains a separate client accounting action subject to the existing accounting engine, posting permissions, period checks and audit trail.

## Client accounting workspace

The client workspace first requests `GET /me/` in the selected client organization context, then loads only permitted modules. Existing endpoints are used for:

- chart of accounts, journal register and journal posting;
- trial balance, general ledger, account balances, balance sheet, income statement, cash flow and retained earnings;
- bank accounts, bank transactions and bank reconciliation registers.

The financial statements are rendered as tables and sections rather than raw JSON. The date range is selectable for the reports and general ledger. Bank reconciliation information in the firm client view is read-only; the existing client-side financial operations module remains the place to import statements, match transactions and complete reconciliations.

## Tenant isolation and RLS

- `AccountingPracticeAssignment` and `AccountingPracticeReview` inherit `TenantModel`, so their organization key is the accounting firm and the core post-migrate RLS setup applies `app.current_org` policies to both tables.
- Client grants are still read in the client tenant context.
- Client ledger endpoints are called with the selected client organization context. TenantMiddleware validates active membership or the active accountant grant and effective permissions.
- The frontend does not treat UI permission checks as authorization. Backend middleware, DRF permission checks, service validation and PostgreSQL RLS remain authoritative.
- Assignment and review records never contain copies of client journal lines, bank statement rows or financial balances.

## Validation coverage

The new integration tests cover:
- unassigned firm staff being denied client-tenant access;
- assignment scope constrained by the client grant and firm role;
- successful staff client access after assignment;
- review task assignment to a member with client journal-view access;
- reviewer state transitions; and
- review approval leaving the client journal in draft.

The repository CI workflow also runs Django checks, migration checks, the Django test suite and a Next.js production build.
