# Leznard frontend

This Next.js application carries forward the supplied Leznard React/TSX interface. The original dashboard components, navigation definitions, visual styles and interaction patterns are retained in `app/page.jsx`; the login and organization-selection flow now use the Django API instead of the prototype's hardcoded identity and company list.

## Requirements

- Node.js 20.9 or newer
- The Leznard Django API running locally or at a reachable backend URL

## Run locally

```bash
npm install
LEZNARD_BACKEND_URL=http://127.0.0.1:8000 npm run dev
```

Open `http://localhost:3000`.

The Next.js rewrite proxies `/api/v1/*` to `LEZNARD_BACKEND_URL`, keeping the browser session on the frontend origin. Set `LEZNARD_BACKEND_URL` to the deployed Django origin when testing against a remote backend.

## Connected API behavior in this batch

- `POST /api/v1/login/` authenticates with the Django session and returns the user's organizations.
- `GET /api/v1/me/` restores an existing session when the app is refreshed.
- `/register` creates a user and first company workspace through `POST /api/v1/register/`, then redirects into the authenticated workspace selector.
- The workspace selector displays only organizations returned by the authenticated API.
- Selecting an organization sends its ID as `X-Organization-ID` on subsequent requests.
- The connected dashboard loads metrics according to the selected organization's registered business type instead of requesting property records for every company.
- Organization profile details are requested only when the active membership includes `access.role.manage`; the API remains authoritative for all other permissions.
- Operational modules now load read-only records from their Django endpoints, including properties, tenancies, rent receivables, maintenance, sales invoices, purchase bills, banking, accounts, journals, projects, BOQs, subcontractors, inventory and organization settings.
- Paginated API responses expose Previous/Next controls. Each request keeps the selected `X-Organization-ID` context.
- Modules are hidden when the selected membership does not include any of their required view permissions. Backend permission checks remain authoritative.
- `POST /api/v1/logout/` ends the session.
- The `/tenant-portal` route resolves the signed-in renter's authorized companies through `GET /portal/companies/`, supports switching between those companies, and uses the returned tenancy unit ID and company base currency.
- The `/accounting-practice` route is linked from the selected Accounting Firm workspace and uses the already-merged firm invitation APIs.
- API calls include browser credentials and forward the Django CSRF cookie when available.

## Scope note

The existing Leznard visual direction is preserved. Connected operational screens display only records returned by the selected organization's API; empty collections remain empty and permission failures are shown rather than replaced with sample data. These module views are read-only in this integration batch. Create, edit, posting, approval and deletion workflows will be connected separately after their request and permission contracts are implemented and tested.
