// Pure property-management response and form-payload helpers.
export function rows(data) { return Array.isArray(data) ? data : (data && Array.isArray(data.results) ? data.results : []); }
export function clean(data) { return Object.fromEntries(Object.entries(data).filter((entry) => entry[1] !== '' && entry[1] !== null && entry[1] !== undefined)); }
