'use client';

import { useEffect, useState } from 'react';
import { dateTime, isoDate, time } from '@/lib/format';
import type { LiveTraffic } from '@/types/analytics';
import { useReport } from '../shared/use-traffic';

/**
 * What happens on the website now, asked again some seconds after every answer and at once when the tab is looked at again;
 * a hidden tab does not ask. When the connection is lost the last numbers stay, and `error` says so until the next answer.
 */
export function useLive(seconds = 10) {
  const live = useReport<LiveTraffic>('live', {});
  const { data, error, reloadQuietly } = live;
  const [answeredAt, setAnsweredAt] = useState<number | null>(null);

  useEffect(() => {
    if (data) setAnsweredAt(Date.now());
  }, [data]);
  useEffect(() => {
    if (!data && !error) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
      timer = document.hidden ? undefined : setTimeout(reloadQuietly, seconds * 1000);
    };
    const onVisibility = () => {
      clearTimeout(timer);
      if (!document.hidden) reloadQuietly();
    };
    wait();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [data, error, reloadQuietly, seconds]);

  return { ...live, answeredAt };
}

/** "8 s ago", "3 min ago", "2:05 pm": seen from the last answer, so that a wrong clock on this computer does not matter. */
export function agoAt(iso: string, now: string): string {
  const seconds = Math.max(0, Math.round((Date.parse(now) - Date.parse(iso)) / 1000));
  if (seconds < 5) return 'now';
  if (seconds < 60) return `${seconds} s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  return isoDate(iso) === isoDate(now) ? time(iso) : dateTime(iso);
}
