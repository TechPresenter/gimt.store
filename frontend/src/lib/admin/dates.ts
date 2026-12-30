import { date, isoDate } from '@/lib/format';

/** Whole days, YYYY-MM-DD in Indian time, both ends included. */
export interface DateRange {
  from: string;
  to: string;
}

export const today = () => isoDate(new Date());

export const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** "2026-11-26" → "Nov 26, 2026" */
export function shortDate(day: string): string {
  const [d, month, year] = date(day).split(' ');
  return `${month} ${d}, ${year}`;
}

/** "Nov 26, 2026 – Dec 26, 2026", or one date when both ends are equal. */
export const rangeText = ({ from, to }: DateRange) => (from === to ? shortDate(from) : `${shortDate(from)} – ${shortDate(to)}`);

const lastDays = (days: number) => (): DateRange => ({ from: addDays(today(), 1 - days), to: today() });

function month(offset: number): DateRange {
  const [year = 0, now = 1] = today().split('-').map(Number);
  const day = (monthIndex: number, dayOfMonth: number) => new Date(Date.UTC(year, monthIndex, dayOfMonth)).toISOString().slice(0, 10);
  return { from: day(now - 1 + offset, 1), to: offset === 0 ? today() : day(now + offset, 0) };
}

/** Indian financial year, April to March. */
function financialYear(offset: number): DateRange {
  const [year = 0, now = 1] = today().split('-').map(Number);
  const start = (now >= 4 ? year : year - 1) + offset;
  return { from: `${start}-04-01`, to: offset === 0 ? today() : `${start + 1}-03-31` };
}

export const PRESETS = [
  { key: 'today', label: 'Today', range: lastDays(1) },
  { key: 'yesterday', label: 'Yesterday', range: () => ({ from: addDays(today(), -1), to: addDays(today(), -1) }) },
  { key: '7d', label: 'Last 7 days', range: lastDays(7) },
  { key: '30d', label: 'Last 30 days', range: lastDays(30) },
  { key: '90d', label: 'Last 90 days', range: lastDays(90) },
  { key: 'month', label: 'This month', range: () => month(0) },
  { key: 'last-month', label: 'Last month', range: () => month(-1) },
  { key: 'year', label: 'Last 12 months', range: lastDays(365) },
  { key: 'fy', label: 'This financial year', range: () => financialYear(0) },
  { key: 'last-fy', label: 'Last financial year', range: () => financialYear(-1) },
] as const satisfies { key: string; label: string; range: () => DateRange }[];

export type PresetKey = (typeof PRESETS)[number]['key'];

export const presetRange = (key: PresetKey): DateRange => (PRESETS.find((p) => p.key === key) ?? PRESETS[3]).range();

/** The preset of these days. On the 7th "This month" and "Last 7 days" are the same: then it is the one that was `picked`. */
export function presetOf(range: DateRange, picked?: string | null) {
  const same = PRESETS.filter((p) => {
    const { from, to } = p.range();
    return from === range.from && to === range.to;
  });
  return same.find(({ key }) => key === picked) ?? same[0];
}

/** ISO date → value of <input type="datetime-local"> in Indian time, and back. */
export const toLocalInput = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 16) : '');
export const fromLocalInput = (value: string) => (value ? `${value}:00+05:30` : null);

/** "just now", "12 min ago", "3 h ago", "yesterday", then the date. */
export function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60 && isoDate(iso) === today()) return `${Math.floor(minutes / 60)} h ago`;
  return isoDate(iso) === addDays(today(), -1) ? 'yesterday' : date(iso);
}
