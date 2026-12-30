'use client';

import { usePathname } from 'next/navigation';
import { useLayoutEffect, useMemo, useState } from 'react';
import type { Device, ShowRules } from '@/types/design';
import { useAuth } from '@/components/providers/auth';
import { deviceNow, onDevice } from '@/lib/design/devices';
import { isReturning, isTimeFor, suits } from '@/lib/show-rules';

/** What the rules depend on, as it is now. */
interface Moment {
  path: string;
  device: Device;
  now: number;
  isReturning: boolean;
  /** Since this page was opened, and the furthest it was scrolled in percent. */
  seconds: number;
  percent: number;
}
const CLOCK_MS = 20_000;

/** Which of these things this visitor sees now. null until the browser has looked: on the server nobody knows it. */
export function useShown<T extends { rules: ShowRules }>(items: T[]): { items: T[]; device: Device } | null {
  const path = usePathname();
  const { status } = useAuth();
  const [moment, setMoment] = useState<Moment | null>(null);

  useLayoutEffect(() => {
    const opened = Date.now();
    let percent = 0;
    const look = () => setMoment({ path, device: deviceNow(), now: Date.now(), isReturning: isReturning(), seconds: (Date.now() - opened) / 1000, percent });
    look();
    const rules = items.map((item) => item.rules);
    const timers = [...new Set(rules.map((rule) => rule.after_seconds))].filter(Boolean).map((seconds) => setTimeout(look, seconds * 1000 + 20));
    const clock = rules.some(({ hours, starts_at, ends_at }) => hours || starts_at || ends_at) ? setInterval(look, CLOCK_MS) : undefined;
    const steps = rules.map((rule) => rule.after_percent).filter(Boolean);
    function onScroll() {
      const room = document.documentElement.scrollHeight - window.innerHeight;
      const before = percent;
      percent = Math.max(percent, room > 0 ? (window.scrollY / room) * 100 : 100);
      if (steps.some((step) => before < step && percent >= step)) look();
    }
    if (steps.length) window.addEventListener('scroll', onScroll, { passive: true });
    const stopWatching = onDevice(look);
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(clock);
      window.removeEventListener('scroll', onScroll);
      stopWatching();
    };
  }, [items, path]);

  return useMemo(() => {
    if (moment?.path !== path) return null;
    const visitor = { ...moment, isMember: status === 'member' };
    const shown = items.filter(({ rules }) => {
      if (rules.audience !== 'all' && status === 'loading') return false;
      return suits(rules, visitor) && isTimeFor(rules, moment.now) && moment.seconds >= rules.after_seconds && moment.percent >= rules.after_percent;
    });
    return { items: shown, device: moment.device };
  }, [items, moment, path, status]);
}
