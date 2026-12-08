const API_BASE = (process.env.NEXT_PUBLIC_LEZNARD_API_BASE_URL || '/api/v1').replace(/\/$/, '');

function readCookie(name) {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const entry = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
}

function getErrorMessage(payload, status) {
  if (typeof payload === 'string') {
    // Do not expose a full HTML error page to the user.
    return payload.trim().startsWith('<')
      ? `The server returned an unexpected response (${status}). Please try again.`
      : payload;
  }

  const detail = payload?.error?.message || payload?.detail || payload?.error?.details || payload;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) return detail.map(String).join(', ');
  if (detail && typeof detail === 'object') {
    const messages = Object.entries(detail).map(([field, value]) => {
      const text = Array.isArray(value) ? value.map(String).join(', ') : String(value);
      return `${field.replaceAll('_', ' ')}: ${text}`;
    });
    if (messages.length) return messages.join('; ');
  }
  return `Request failed (${status})`;
}

export async function apiRequest(path, { method = 'GET', body, organizationId, headers = {}, ...options } = {}) {
  const requestHeaders = new Headers(headers);
  const requestMethod = method.toUpperCase();
  requestHeaders.set('Accept', 'application/json');

  if (body !== undefined && !(body instanceof FormData)) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (organizationId) requestHeaders.set('X-Organization-ID', organizationId);

  const csrfToken = readCookie('csrftoken');
  if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(requestMethod)) {
    requestHeaders.set('X-CSRFToken', csrfToken);
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${API_BASE}${normalizedPath}`, {
    ...options,
    method: requestMethod,
    headers: requestHeaders,
    credentials: 'include',
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body)
  });

  if (response.status === 204) return null;

  const contentType = response.headers.get('content-type') || '';
  let payload;
  if (contentType.includes('application/json')) {
    payload = await response.json();
  } else {
    payload = await response.text();
  }

  if (!response.ok) {
    const error = new Error(getErrorMessage(payload, response.status));
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}
