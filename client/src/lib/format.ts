/**
 * Display helpers. Money arrives from the API as strings (e.g. "1240.50");
 * format it only for display, never do maths on it in the browser.
 */
const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
});

export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return inr.format(Number(value));
}

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Kolkata',
});

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  return dateFmt.format(typeof value === 'string' ? new Date(value) : value);
}


/**
 * Quantity for display: drops trailing zeros and groups digits Indian-style.
 * "1240.000" -> "1,240"   "2.500" -> "2.5"
 */
export function formatQty(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '—';
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 }).format(Number(value));
}