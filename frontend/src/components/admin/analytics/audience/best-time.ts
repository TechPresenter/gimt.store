import type { DateRange } from '@/lib/admin/dates';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** Hours of the busy part of a day. */
const SPAN = 3;
const FEW = 50;
const clock = (hour: number) => `${hour % 12 || 12} ${hour % 24 < 12 ? 'am' : 'pm'}`;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const indexOfTop = (values: number[]) => values.indexOf(Math.max(...values));

/** How often each weekday is part of a period, Monday first: 30 days hold five of some and four of the others. */
function weekdaysIn({ from, to }: DateRange): number[] {
  const first = Date.parse(from);
  const days = Math.round((Date.parse(to) - first) / 86_400_000) + 1;
  const start = (new Date(first).getUTCDay() + 6) % 7;
  return DAYS.map((_, day) => Math.floor((days + 6 - ((day - start + 7) % 7)) / 7));
}

/** One sentence on when an e-mail or an offer reaches most people. `hours`: visits by weekday (Monday first) and hour. */
export function bestTime(hours: number[][], range: DateRange): string {
  if (sum(hours.flat()) < FEW) return 'There are too few visits in this period to say when an e-mail or an offer works best. Choose a longer period.';
  const byHour = Array.from({ length: 24 }, (_, hour) => sum(hours.map((day) => day[hour] ?? 0)));
  const start = indexOfTop(byHour.map((_, hour) => sum(Array.from({ length: SPAN }, (_, i) => byHour[(hour + i) % 24] ?? 0))));
  const times = `between ${clock(start)} and ${clock(start + SPAN)}`;
  const advice = `Send e-mails and start offers at about ${clock(start + 23)}, just before.`;
  const often = weekdaysIn(range);
  if (often.includes(0)) return `Most people come ${times}. ${advice}`;
  const day = DAYS[indexOfTop(hours.map((values, i) => sum(values) / often[i]!))];
  return `Most people come ${times}, and on average ${day} is the busiest day. ${advice}`;
}
