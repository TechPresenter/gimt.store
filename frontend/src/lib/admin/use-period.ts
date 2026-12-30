'use client';

import { useSearchParams } from 'next/navigation';
import { toQuery } from '@/lib/query';
import { presetOf, presetRange, type DateRange, type PresetKey } from './dates';

const isDay = (value: string | null): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** The period of a page. It lives in the URL, so that a reload or a shared link shows the same numbers. */
export function usePeriod() {
  const params = useSearchParams();
  const [from, to] = [params.get('from'), params.get('to')];
  const range = isDay(from) && isDay(to) ? { from, to } : presetRange('30d');
  return {
    range,
    preset: presetOf(range, params.get('period'))?.key,
    setRange: (next: DateRange, preset: PresetKey | undefined = presetOf(next)?.key) => history.replaceState(null, '', location.pathname + (preset === '30d' ? '' : toQuery({ ...next, period: preset }))),
  };
}
