/**
 * Date helpers that use Indian time (Asia/Kolkata), so "today" is the shop's today
 * even when the server runs in another time zone.
 */

/** Today's date in India as YYYY-MM-DD. */
export function todayInIndia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

/** Start of the current Indian financial year (1 April) as YYYY-MM-DD. */
export function financialYearStart(today = todayInIndia()): string {
  const [year, month] = today.split('-').map(Number);
  return `${month >= 4 ? year : year - 1}-04-01`;
}

/** Whole days from a YYYY-MM-DD date until today (India). Never negative. */
export function daysSince(date: string | null): number | null {
  if (!date) return null;
  const ms = Date.parse(todayInIndia()) - Date.parse(date);
  return Math.max(0, Math.round(ms / 86_400_000));
}

/** Adds whole days to a YYYY-MM-DD date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}