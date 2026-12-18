# Accounting practice workspace

The accounting practice workspace uses the existing accountant-client grant model and the client organization's tenant context. Client ledger data is not copied into the firm organization.

## Firm team and client assignments

Existing organization APIs continue to manage firm membership:
- GET /api/v1/organization-members/
- PATCH /api/v1/organization-members/{membership_id}/
- GET /api/v1/roles/
- GET, POST /api/v1/invitations/
- POST /api/v1/invitations/{invitation_id}/revoke/

The assignment-aware client directory is available to all active firm members and returns all active-grant clients to practice managers, but only explicitly assigned clients to ordinary staff:
- GET /api/v1/accounting-practice/clients/

The accounting-practice assignment API adds firm-owned assignments:
- GET /api/v1/accounting-practice/assignments/
- POST /api/v1/accounting-practice/assignments/
- POST /api/v1/accounting-practice/assignments/{assignment_id}/revoke/

Each assignment belongs to the accounting firm's tenant and identifies a client organization, an active firm member and a permission subset. The selected permissions must be included in the client's active accountant grant and in the staff member's firm role. Accounting-firm Manager roles receive the scoped accounting.practice.manage permission, allowing practice oversight without granting organization role-administration powers. Practice managers can supervise all active client grants, but their client permissions remain intersected with their firm role. Administrators with access.role.manage can also supervise grants. Other staff require an active assignment. The accounting.practice.manage permission is not client-grantable. Effective client permissions are the intersection of the client grant, firm role and client assignment.

Assignment rows inherit TenantModel row-level security. Client grants remain owned by the client tenant. Revoking a grant or staff assignment removes the staff member's effective client access without changing client-company memberships. Existing non-manager firm staff who previously relied on the old firm-wide grant behavior must receive an explicit assignment before continuing to access that client; no broad automatic backfill is performed because that would recreate the over-broad access this feature is designed to prevent.

## Journal review workflow

- GET, POST /api/v1/accounting-practice/reviews/
- POST /api/v1/accounting-practice/reviews/{review_id}/decision/

A practice manager can assign an active client draft journal to an active firm member who has journal-view access to that client. Assigned reviewers can approve or reject; a rejection requires a reason. If a reviewer loses active client access, a practice manager can reassign the pending review to another eligible staff member; the reassignment is recorded in review history. Review events record the request and decision in the firm tenant. Approval is a review decision only: it does not post the client journal. Posting remains a separate client-tenant action subject to the live client grant, permissions and accounting posting validations. Review data is hidden if the client's grant or the reviewer's assignment is no longer active.

## Bank reconciliation

The workspace integrates existing client-tenant banking APIs; it does not duplicate banking models or posting logic:
- GET /api/v1/bank-accounts/
- GET /api/v1/bank-transactions/
- POST /api/v1/bank-transactions/import/
- POST /api/v1/bank-transactions/{transaction_id}/match/
- GET, POST /api/v1/bank-reconciliations/
- POST /api/v1/bank-reconciliations/{reconciliation_id}/complete/

Statement import, exact ledger matching, period validation and reconciliation completion remain enforced by the existing banking services. The workspace supplies the client's X-Organization-ID and relies on backend permissions and PostgreSQL RLS.

## Accounting workspace

The dedicated page loads chart of accounts, journals, trial balance, account-level general ledger activity, general ledger balances, balance sheet, income statement, cash flow and retained earnings according to the effective client permissions. The account-level drilldown uses GET /api/v1/reports/general-ledger/?account={account_id}&start={start_date}&end={end_date}. Financial statements are displayed as tables. Journal posting remains an explicit client-tenant action and is not implied by review approval.

## Security and operational notes

- Never aggregate or copy client balances into the firm tenant.
- A client owner controls whether the firm has access and which permissions are granted.
- Firm role and client assignment permissions can only narrow that grant.
- The UI permission checks are convenience controls; backend permission checks and RLS remain authoritative.
- Review history and assignments are firm-owned tenant records and are covered by the existing tenant RLS policy.
