// Pure helpers for rendering API-backed workspace tables.
export function rowsFrom(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value.results)) return value.results;
  for (const key of ['items', 'entries', 'accounts', 'records', 'data']) {
    if (Array.isArray(value[key])) return value[key];
  }
  return Object.keys(value).length ? [value] : [];
}

export function countFrom(value, rows) {
  if (Number.isInteger(value?.count)) return value.count;
  if (Number.isInteger(value?.total)) return value.total;
  return rows.length;
}

export function labelFor(key) {
  return String(key)
    .replaceAll('_', ' ')
    .replace(/\\b\\w/g, (letter) => letter.toUpperCase());
}

export function cellText(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.length ? value.map(cellText).join(', ') : '—';
  if (typeof value === 'object') {
    if (value.name) return String(value.name);
    if (value.label) return String(value.label);
    return JSON.stringify(value);
  }
  return String(value);
}
