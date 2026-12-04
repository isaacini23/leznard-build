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
- The connected workspace requests `/me/`, `/organizations/current/`, `/properties/`, `/units/`, `/tenancies/`, `/sales-invoices/`, `/purchase-bills/` and `/bank-accounts/`.
- `POST /api/v1/logout/` ends the session.
- API calls include browser credentials and forward the Django CSRF cookie when available.

## Scope note

The full supplied dashboard remains in the codebase as the UI implementation reference. This first integration batch deliberately does not display its hardcoded sample company records as if they were live customer data. The connected workspace shows live API-derived counts and organization details only. Operational screens will be switched over module by module as their serializer contracts are verified.
