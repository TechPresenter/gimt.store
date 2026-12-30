import { addDays, rangeText, shortDate } from '@/lib/admin/dates';
import type { SalesReport } from '@/types/admin';

type Day = SalesReport['by_day'][number];

const size = (days: number): 'day' | 'week' | 'month' => (days <= 31 ? 'day' : days <= 184 ? 'week' : 'month');

/** Adds the days of long periods up to weeks or months, so that the chart stays readable. */
export function salesPoints(days: Day[]) {
  const step = size(days.length);
  const groups = new Map<string, Day[]>();
  days.forEach((day, i) => {
    const key = step === 'month' ? day.date.slice(0, 7) : step === 'week' ? String(Math.floor(i / 7)) : day.date;
    groups.set(key, [...(groups.get(key) ?? []), day]);
  });
  const points = [...groups.values()].map((group) => {
    const from = group[0]?.date ?? '';
    const to = group.at(-1)?.date ?? from;
    const [monthDay = '', year] = shortDate(from).split(', ');
    return {
      label: step === 'month' ? `${monthDay.split(' ')[0]} ${year}` : monthDay,
      title: rangeText({ from, to: step === 'week' ? addDays(from, group.length - 1) : to }),
      values: {
        revenue: Math.round(group.reduce((sum, day) => sum + day.revenue, 0) * 100) / 100,
        orders: group.reduce((sum, day) => sum + day.orders, 0),
      },
    };
  });
  return { step, points };
}
