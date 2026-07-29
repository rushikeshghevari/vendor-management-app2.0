/** Generic, locale-aware date formatting shared across every module's UI. */
export function formatDate(value: string | Date, options?: Intl.DateTimeFormatOptions): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat(
    'en-IN',
    options ?? { day: '2-digit', month: 'short', year: 'numeric' },
  ).format(date);
}

/**
 * Parses a `YYYY-MM-DD` (or full ISO) date string as a LOCAL calendar
 * date — deliberately never `new Date(isoString)`, which parses a
 * date-only string as UTC midnight and can silently render a day off in
 * negative-UTC-offset timezones. Every `DatePicker` consumer round-trips
 * through this pair (`parseIsoDateLocal`/`toIsoDateLocal`) specifically
 * so "respect the device's timezone" holds for the date the user *sees*,
 * not just the one the backend stores.
 */
export function parseIsoDateLocal(iso: string): Date {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  return new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1);
}

/** Inverse of `parseIsoDateLocal` — serializes a `Date` back to `YYYY-MM-DD` using its LOCAL year/month/day, never `.toISOString()` (which converts to UTC first and can shift the calendar date by one, the same failure mode in reverse). This is the ISO shape sent to the backend; only display goes through `formatDateDMY`. */
export function toIsoDateLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** DD/MM/YYYY — the fixed display format every date *input* (as opposed to a general read-only timestamp, which stays on `formatDate`) uses, driven by the shared `DatePicker` component. */
export function formatDateDMY(iso: string): string {
  const date = parseIsoDateLocal(iso);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

/** Generic currency formatting (defaults to INR, matching an internal enterprise deployment). */
export function formatCurrency(amount: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(amount);
}

const RELATIVE_TIME_UNITS: { limit: number; divisor: number; unit: string; plural: string }[] = [
  { limit: 60, divisor: 1, unit: 'second', plural: 'seconds' },
  { limit: 3600, divisor: 60, unit: 'minute', plural: 'minutes' },
  { limit: 86400, divisor: 3600, unit: 'hour', plural: 'hours' },
  { limit: 604800, divisor: 86400, unit: 'day', plural: 'days' },
  { limit: 2629800, divisor: 604800, unit: 'week', plural: 'weeks' },
  { limit: 31557600, divisor: 2629800, unit: 'month', plural: 'months' },
];

/** "3 hours ago"-style relative timestamp — falls back to `formatDate` past a year, where "N months ago" stops being useful at a glance. */
export function formatRelativeTime(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  const elapsedSeconds = (Date.now() - date.getTime()) / 1000;

  if (elapsedSeconds < 0) {
    return formatDate(date);
  }
  
  if (elapsedSeconds < 10) {
    return 'just now';
  }

  for (const { limit, divisor, unit, plural } of RELATIVE_TIME_UNITS) {
    if (elapsedSeconds < limit) {
      const amount = Math.round(elapsedSeconds / divisor);
      return `${amount} ${amount === 1 ? unit : plural} ago`;
    }
  }
  return formatDate(date);
}
