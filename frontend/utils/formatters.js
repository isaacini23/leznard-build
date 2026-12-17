/** Formats a dashboard count without displaying null or undefined. */
export function formatCount(value) {
  return value == null ? '—' : value.toLocaleString();
}
