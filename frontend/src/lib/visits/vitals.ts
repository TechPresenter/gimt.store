import type { WebVital } from '@/types/analytics';

type Values = Partial<Record<WebVital, number>>;
interface LayoutShift extends PerformanceEntry {
  value: number;
  hadRecentInput: boolean;
}

/** The delay that all but one in 50 interactions stay below. */
export const inpOf = (delays: number[], count: number): number | undefined => delays.sort((a, b) => b - a)[Math.min(delays.length - 1, Math.floor(count / 50))];

/** Adds up shifts that follow each other within a second, for five seconds at most, and keeps the worst such window. */
export function shiftWindows() {
  let [worst, sum, first, last] = [0, 0, 0, 0];
  return {
    add(at: number, value: number) {
      if (!sum || at - last >= 1000 || at - first >= 5000) [sum, first] = [0, at];
      sum += value;
      last = at;
      worst = Math.max(worst, sum);
    },
    worst: () => worst,
  };
}

/** Speed of the first page of a load as its visitor felt it, by the definitions of web.dev. Returns how to read it. */
export function watchVitals(): () => Values {
  const found: Values = {};
  const watchers: (() => void)[] = [];
  const { responseStart = 0, activationStart = 0 } = (performance.getEntriesByType('navigation')[0] ?? {}) as { responseStart?: number; activationStart?: number };
  /** A page that the browser prepared in the background begins when it is shown. */
  const since = (time: number) => Math.round(Math.max(0, time - activationStart));
  // What is painted in a tab after it was in the background says nothing about speed.
  let hiddenAt = document.hidden ? 0 : (performance.getEntriesByType('visibility-state').find(({ name, startTime }) => name === 'hidden' && startTime >= activationStart)?.startTime ?? Infinity);

  /** Returns whether this browser can measure it. */
  function observe<T extends PerformanceEntry>(type: string, take: (entry: T) => void, durationThreshold?: number): boolean {
    if (!globalThis.PerformanceObserver?.supportedEntryTypes?.includes(type)) return false;
    const observer = new PerformanceObserver((list) => (list.getEntries() as T[]).forEach(take));
    observer.observe({ type, buffered: true, durationThreshold } as PerformanceObserverInit);
    watchers.push(() => (observer.takeRecords() as T[]).forEach(take));
    return true;
  }

  const seePaint = (key: 'fcp' | 'lcp') => (entry: PerformanceEntry) => {
    if (entry.startTime < hiddenAt && entry.name !== 'first-paint') found[key] = since(entry.startTime);
  };
  observe('paint', seePaint('fcp'));
  observe('largest-contentful-paint', seePaint('lcp'));
  const shifts = shiftWindows();
  const seesShifts = observe<LayoutShift>('layout-shift', ({ startTime, value, hadRecentInput }) => hadRecentInput || shifts.add(startTime, value));
  const interactions = new Map<number, number>();
  const seeInteraction = ({ interactionId: id, duration }: PerformanceEventTiming) => id && interactions.set(id, Math.max(interactions.get(id) ?? 0, duration));
  observe('event', seeInteraction, 40);
  observe('first-input', seeInteraction);

  return () => {
    watchers.forEach((catchUp) => catchUp());
    hiddenAt = Math.min(hiddenAt, performance.now());
    const ttfb = responseStart ? { ttfb: since(responseStart) } : {};
    if (found.fcp === undefined) return ttfb;
    const inp = inpOf([...interactions.values()], (performance as { interactionCount?: number }).interactionCount ?? 0);
    return { ...ttfb, ...found, ...(seesShifts && { cls: Math.round(shifts.worst() * 1000) }), ...(inp !== undefined && { inp: Math.round(inp) }) };
  };
}
