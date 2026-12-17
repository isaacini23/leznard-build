// Formatting and response-shape helpers used by the accounting-practice route.
export const asArray = (value) => Array.isArray(value) ? value : value?.results || [];
export const pretty = (value) => String(value || 'unknown').replaceAll('_', ' ');
export const date = (value) => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
