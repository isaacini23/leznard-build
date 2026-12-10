# API conventions

These apply to every endpoint under `/api/v1/`. (Pagination has its own page: `api-pagination.md`.)

## Errors

Every error response has this shape:

```json
{
  "error": {
    "code": "validation_error",
    "message": "display name: This field is required.",
    "details": { "display_name": ["This field is required."] }
  }
}
```

- `code` is stable and safe to branch on: `validation_error` (400), `not_authenticated` (401),
  `permission_denied` (403), `not_found` (404), `method_not_allowed` (405), `conflict` (409),
  `throttled` (429), `server_error` (5xx).
- `message` is a short sentence you can show to the user as it is.
- `details` is always an object. Keys are field names; a problem that belongs to no single field is
  under `non_field_errors`. Errors inside nested lines are nested (`lines: [{"revenue_account": [...]}]`).
  Use it to put messages next to inputs.

## Signed-out and not allowed

- A request with no valid session gets **401** with `WWW-Authenticate: Session`. Send the user to sign-in.
- A signed-in user who lacks the permission, or does not belong to the organization in
  `X-Organization-ID`, gets **403**.

## Unknown URLs and server errors

Unknown `/api/` URLs return a JSON 404 and unexpected failures a JSON 500, both in the shape above.

## Money

Every amount is a **string** with its decimals (`"1000.0000"`), never a JSON number, so no precision
is lost. Parse it with a decimal library, or display it as it is. The number of decimals can differ by
endpoint (2 for report totals, 4 for documents).

## Browser sessions and CSRF

The web app uses the Django session cookie. Writes (anything but GET) from a browser must send the
`csrftoken` cookie value in an `X-CSRFToken` header. If the front end is served from a different origin
than the API, or through a proxy, list its origin in `LEZNARD_CSRF_TRUSTED_ORIGINS`
(comma-separated, e.g. `https://app.example.com`); otherwise writes, including sign-out, are refused
with 403. In development `http://localhost:3000` and `http://127.0.0.1:3000` are trusted by default.
`LEZNARD_ALLOWED_HOSTS` (comma-separated) sets `ALLOWED_HOSTS`.
