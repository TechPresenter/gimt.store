const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const paise = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const number = (value: number) => whole.format(value);

/** ₹12,48,320 · ₹499.50 · -₹20 */
export function inr(value: number): string {
  const amount = Math.abs(value);
  return `${value < 0 ? '-' : ''}₹${Number.isInteger(amount) ? whole.format(amount) : paise.format(amount)}`;
}

/** Fixed digits without trailing zeros: 12.50 → 12.5, 100.00 → 100 */
const trim = (value: number, digits = 2) => String(Number(value.toFixed(digits)));

/** ₹12.48L · ₹1.2Cr · ₹45K, for dashboards. */
export function inrCompact(value: number): string {
  const amount = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (amount >= 1e7) return `${sign}₹${trim(amount / 1e7)}Cr`;
  if (amount >= 1e5) return `${sign}₹${trim(amount / 1e5)}L`;
  if (amount >= 1e3) return `${sign}₹${trim(amount / 1e3)}K`;
  return inr(value);
}

export const percent = (value: number, digits = 0) => `${trim(value, digits)}%`;

/** 9,840 · 12.4K · 3.1L · 1.2Cr, for axes and tiles with little room. */
export const compact = (value: number) => (Math.abs(value) < 10_000 ? number(value) : inrCompact(value).replace('₹', ''));

/** Length of a visit: 45s · 2m 05s · 1h 12m */
export function duration(seconds: number): string {
  const total = Math.round(seconds);
  if (total < 60) return `${total}s`;
  const [hours, minutes] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60)];
  return hours ? `${hours}h ${String(minutes).padStart(2, '0')}m` : `${minutes}m ${String(total % 60).padStart(2, '0')}s`;
}

/** Shifted to IST and read as UTC, so server and browser always print the same text. */
const ist = (iso: string | Date) => new Date(new Date(iso).getTime() + 5.5 * 3_600_000);

/** 27 Dec 2026 */
export function date(iso: string | Date): string {
  const d = ist(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** 3:05 pm */
export function time(iso: string | Date): string {
  const d = ist(iso);
  const h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** 27 Dec 2026, 3:05 pm */
export const dateTime = (iso: string | Date) => `${date(iso)}, ${time(iso)}`;

/** YYYY-MM-DD in IST, for date inputs and report ranges. */
export const isoDate = (value: string | Date) => ist(value).toISOString().slice(0, 10);

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
  return bytes < 1024 ** 3 ? `${trim(bytes / 1024 ** 2, 1)} MB` : `${trim(bytes / 1024 ** 3, 2)} GB`;
}

/** plural(3, 'item') → "3 items" */
export const plural = (count: number, one: string, many = `${one}s`) => `${number(count)} ${count === 1 ? one : many}`;
