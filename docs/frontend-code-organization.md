# Frontend code organisation and function reference

This guide describes the frontend's reusable-code conventions and the modules introduced by the refactoring batch.

## Folder responsibilities

- `app/`: Next.js routes and route-level composition. Keep page files focused on screen composition and route state.
- `components/`: reusable visual components. Group feature-specific components in subfolders.
- `config/`: static product, business-type, navigation, and permission-display configuration.
- `data/`: prototype/demo fixtures only; never use these as a fallback for live organization API data.
- `hooks/`: reusable React state and lifecycle behaviour. Custom hooks must follow React hook rules.
- `lib/`: infrastructure integrations such as the authenticated API client.
- `services/`: feature-level API operations when a feature needs a dedicated service layer.
- `utils/`: pure, framework-independent formatting and data helpers.
- `docs/`: architecture notes and the maintained function catalogue.

## Extracted modules

### `components/shared/financial-visuals.jsx`

| Export | Purpose | Inputs |
|---|---|---|
| `StatusBadge` | Displays a status label with a semantic colour treatment. | `status` |
| `FinancialBarChart` | Displays a two-series revenue/expense bar chart and peak-period summary. | `title`, `data`, optional `revLabel`, `expLabel` |
| `formatCurrency` | Formats a numeric amount as USD using the existing dashboard formatting rules. | `num` |

### `hooks/use-toast.js`

| Export | Purpose | Inputs / return value |
|---|---|---|
| `useToast` | Owns transient toast state and clears each message after the configured duration. | Optional duration in milliseconds; returns `toastMessage` and `triggerToast(message)`. |

### Existing infrastructure modules

| Module | Export / function | Purpose |
|---|---|---|
| `lib/api.js` | `apiRequest(path, options)` | Sends authenticated API requests, adds organization and CSRF headers, parses responses, and raises structured errors. |
| `lib/api.js` | `readCookie(name)` | Reads a browser cookie for CSRF handling. |
| `lib/api.js` | `getErrorMessage(payload, status)` | Converts API error payloads into a safe user-facing message. |
| `components/workspace-module-view.jsx` | `rowsFrom(value)` | Normalises list-like API payloads into row arrays. |
| `components/workspace-module-view.jsx` | `countFrom(value, rows)` | Uses API-provided totals when available, otherwise the current row count. |
| `components/workspace-module-view.jsx` | `labelFor(key)` | Converts field keys into readable labels. |
| `components/workspace-module-view.jsx` | `cellText(value)` | Converts supported values into safe table-cell text. |

## Import examples

```jsx
import { FinancialBarChart, StatusBadge } from '../components/shared/financial-visuals';
import { useToast } from '../hooks/use-toast';

const { toastMessage, triggerToast } = useToast();
```

## Refactoring rules

1. Keep page files focused on composing screens and coordinating route-level state.
2. Put reusable visual elements in feature or shared component folders.
3. Put React state/effect abstractions in custom hooks; never call hooks from ordinary utility modules.
4. Put pure calculations and formatting in `utils/` or a domain-specific helper module.
5. Put HTTP calls behind `lib/api.js` or feature services; do not duplicate authentication, CSRF, or organisation-header logic.
6. Keep names descriptive and use named exports for shared functions/components.
7. Update this catalogue whenever a shared export is added, moved, renamed, or removed.
8. Do not extract stateful page callbacks unless their dependencies and ownership are explicit; avoid moving closures that depend on page-local state into generic modules.

## Route-level ownership after the refactor

The main `app/page.jsx` remains the owner of route-level React state and coordinates the workspace shell. Authentication restoration, demo workspace actions, authentication screens, and the major practice/business workspace views now live in dedicated hooks, services, and feature components. The remaining route-level code is intentionally limited to state ownership, navigation shell composition, the keyboard shortcut lifecycle, and the connected-workspace shell. Avoid moving state setters into unrelated utilities or creating duplicate state stores.

Live API data and backend permissions remain authoritative. Prototype sample records must never replace empty or failed live API responses.


## Demo workspace data and navigation (second extraction)

### `data/demo-workspaces.js`

| Export | Purpose |
|---|---|
| `INITIAL_TENANTS` | Static prototype fixtures for the property, construction and trading demo workspaces. Used only to initialise the dashboard's demonstration workspace state. |
| `ACCOUNTING_FIRM_PRACTICE` | Static prototype fixture for the isolated accounting-firm practice workspace, including client, review-queue, invitation and staff examples. |

These are demonstration fixtures, not a source of truth for authenticated organisations or live API records. Do not use them as a fallback that masks failed or empty API responses.

### `config/workspace-navigation.js`

| Export | Purpose |
|---|---|
| `MODULE_DEFINITIONS` | Maps workspace module keys to labels, Lucide icons and sidebar sections. |
| `PRACTICE_NAV` | Defines the accounting-practice workspace's sidebar entries and grouping. |

The configuration contains presentation metadata only. Access control and module availability remain enforced by the page's existing permission and workspace logic.


## Business workspace configuration and navigation hook (third extraction)

### `config/business-workspaces.js`

| Export | Purpose |
|---|---|
| `BUSINESS_TYPE_LABELS` | Human-readable labels for supported business types. |
| `BUSINESS_MODULES` | Lists the modules presented for each business type in the authenticated workspace shell. |
| `MODULE_PERMISSIONS` | Maps modules to the permissions required before they appear in authenticated navigation. |
| `WORKSPACE_METRIC_DEFINITIONS` | Defines the API endpoint and permission used to load each business-type dashboard metric. |

These are UI configuration maps, not authorization enforcement. Backend permissions remain authoritative; the frontend only hides modules that the current user cannot access.

### `hooks/use-workspace-navigation.js`

| Export | Purpose |
|---|---|
| `useWorkspaceNavigation(isPracticeWorkspace, currentTenant, accountantSession)` | Groups the selected demo workspace's sidebar entries and applies the existing accountant-session filtering rules. |

### `utils/api-data.js`

| Export | Purpose |
|---|---|
| `countApiRecords(value)` | Extracts a record count from supported paginated or list-shaped API responses, preserving the dashboard's existing fallback behaviour. |

### `utils/formatters.js`

| Export | Purpose |
|---|---|
| `formatCount(value)` | Formats a count with the runtime locale and returns an em dash for a missing value. |


## Dashboard orchestration extraction (fourth extraction)

### `services/demo-workspace-actions.js`

| Export | Purpose |
|---|---|
| `createDemoWorkspaceActions(dependencies)` | Creates the existing prototype workspace event handlers for switching workspaces, toggling demo reconciliation, creating demo documents, changing demo accountant permissions, accepting/declining practice invitations, and assigning practice staff. The handler bodies were moved without changing their state-update rules or user-facing messages. |

The factory receives page-owned state and setters explicitly. It does not own persistent state and does not replace live API operations.

### `hooks/use-organization-session.js`

| Export | Purpose |
|---|---|
| `useOrganizationSession(dependencies)` | Restores the authenticated session, reads the last selected organization from session storage, loads the selected organization's profile and permission-filtered dashboard metrics, and exposes `openOrganizationWorkspace(org)`. |

The existing `/me/` and `/organizations/current/` requests, metric endpoint selection, organization ID propagation, error handling, and session-storage key are unchanged. The hook receives route-owned React setters rather than creating duplicate state.

## Preservation notes

- This batch is a structural move: existing demo action bodies and organization-session control flow are retained.
- No backend, database, API endpoint, request payload, permission name, route, or visual design changes are intended.
- Keep the dashboard as the owner of page state; extracted modules receive the state/setters they need rather than creating competing sources of truth.


## Route and feature helper extraction (fifth extraction)

### `config/business-types.js`

| Export | Purpose |
|---|---|
| `BUSINESS_TYPES` | Registration options for the supported first-organization business types. |

### `config/accounting-practice.js`

| Export | Purpose |
|---|---|
| `PERMISSION_GROUPS` | Grouped permission codes and labels shown in the accounting-firm invitation form. |
| `DEFAULT_PERMISSIONS` | Existing default permission selection for a new invitation. |

### `utils/accounting-practice.js`

| Export | Purpose |
|---|---|
| `asArray(value)` | Normalises list and paginated API response shapes. |
| `pretty(value)` | Converts underscore-separated values to display text. |
| `date(value)` | Formats timestamps using the existing en-NG locale and medium date/time options. |

### `components/accounting-practice/practice-ui.jsx`

| Export | Purpose |
|---|---|
| `StatePill({ value })` | Displays an invitation/access status using the existing status colours. |
| `Empty({ title, description })` | Displays the accounting-practice empty-state presentation. |

### `utils/tenant-portal.js`

| Export | Purpose |
|---|---|
| `money(value, currency)` | Formats currency using the en-NG locale and the supplied/default NGN currency. |
| `date(value)` | Formats dates using the existing en-NG date format. |
| `list(payload)` | Normalises list and paginated renter-portal responses. |

### `components/tenant-portal/portal-ui.jsx`

| Export | Purpose |
|---|---|
| `Status({ value })` | Displays renter-portal rent/maintenance status labels. |
| `Stat({ label, value, detail, icon })` | Displays a renter-portal summary metric card. |

### `utils/property-management.js`

| Export | Purpose |
|---|---|
| `rows(data)` | Normalises property/unit list responses. |
| `clean(data)` | Removes empty form values before existing property/unit API requests. |

### `utils/workspace-module.js`

| Export | Purpose |
|---|---|
| `rowsFrom(value)` | Normalises supported workspace-module API response shapes into rows. |
| `countFrom(value, rows)` | Uses API count/total metadata when present, otherwise the loaded row count. |
| `labelFor(key)` | Converts API field keys into readable column labels. |
| `cellText(value)` | Converts supported API values into safe table-cell display text. |

All of these are moves of existing constants, helpers and presentation components. Their callers and API contracts remain unchanged.

## Authentication screen components

### `components/auth/login-screen.jsx`

| Export | Purpose |
|---|---|
| `LoginScreen(props)` | Renders the existing login screen and submits the same `/login/` request using the existing API client. |

### `components/auth/organization-portal-screen.jsx`

| Export | Purpose |
|---|---|
| `OrganizationPortalScreen(props)` | Renders the organization picker and retains the existing sign-out and organization-selection behavior. |

Both components receive state and callbacks from the route. They do not create a second authentication or organization state store.


## Workspace view component extraction (sixth extraction)

### `components/accounting-practice/workspace-view.jsx`

| Export | Purpose |
|---|---|
| `AccountingPracticeWorkspaceView(props)` | Renders the existing prototype accounting-firm practice dashboard, client directory, review queue, invitations, staff assignments and governance panel. Receives the existing practice data, filters and event handlers from the route. |

### `components/workspace/company-dashboard-overview.jsx`

| Export | Purpose |
|---|---|
| `CompanyDashboardOverview(props)` | Renders the existing company dashboard overview, KPI cards, financial chart, industry widget and recent document summary. |

### Industry-specific operational views

| Module / export | Purpose |
|---|---|
| `workspace/real-estate-operations-view.jsx` — `RealEstateOperationsView(props)` | Existing property, unit, tenancy and maintenance demo screens. |
| `workspace/construction-operations-view.jsx` — `ConstructionOperationsView(props)` | Existing construction project, WBS/BOQ, site materials and subcontractor demo screens. |
| `workspace/inventory-operations-view.jsx` — `InventoryOperationsView(props)` | Existing general-business inventory catalogue screen. |
| `workspace/company-operations-views.jsx` — `CompanyOperationsViews(props)` | Existing invoices/bills, banking/reconciliation, accounting statements and company settings screens. |
| `workspace/workspace-modals.jsx` — `WorkspaceModals(props)` | Existing quick invoice/bill entry modal and global command-search modal. |

These components are presentation extractions. They receive the same state values and callbacks previously referenced inside the route; no API requests, permission rules, data calculations, UI text or styling were intentionally changed.

## Dashboard route size

The main route has been reduced from approximately 3,599 lines before the earlier extraction work to approximately 810 lines after the current component and orchestration extractions. The remaining route code owns shared state and composes the extracted feature views.
