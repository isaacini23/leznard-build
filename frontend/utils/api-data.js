/** Returns a useful record count for supported API response shapes. */
export function countApiRecords(value) {
  if (Number.isInteger(value?.count)) return value.count;
  if (Number.isInteger(value?.total)) return value.total;
  if (Array.isArray(value)) return value.length;
  if (Array.isArray(value?.results)) return value.results.length;
  for (const key of ['items', 'entries', 'accounts', 'records', 'data']) {
    if (Array.isArray(value?.[key])) return value[key].length;
  }
  return value && typeof value === 'object' ? 1 : 0;
}
