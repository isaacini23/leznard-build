// Formatting and response-shape helpers used by the renter portal.
export const money = (value, currency = 'NGN') => {
  const amount = Number(value || 0);
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: currency || 'NGN', maximumFractionDigits: 2 }).format(amount);
};
export const date = (value) => value ? new Date(value).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
export const list = (payload) => Array.isArray(payload) ? payload : payload?.results || [];
