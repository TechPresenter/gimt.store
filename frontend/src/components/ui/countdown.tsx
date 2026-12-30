'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { cn } from '@/lib/cn';

// One shared timer drives every countdown on the page.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let now = 0;

function subscribe(fn: () => void) {
  listeners.add(fn);
  now = Date.now();
  timer ??= setInterval(() => {
    now = Date.now();
    listeners.forEach((notify) => notify());
  }, 1000);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** Milliseconds since the epoch, updated each second; null while rendering on the server and hydrating. */
export const useNow = () => useSyncExternalStore(subscribe, () => now || null, () => null);

/** Whole seconds until then, 0 only when the time is really up; null as long as `now` is. */
export const secondsLeft = (to: string, now: number | null) => (now === null ? null : Math.max(0, Math.ceil((new Date(to).getTime() - now) / 1000)));

interface CountdownProps {
  /** ISO date. */
  to: string;
  /** Called once for each `to`, when the time is up. */
  onEnd?: () => void;
  className?: string;
}

/** 09 : 24 : 56 in pink boxes, with days in front when more than 24 hours remain. */
export function Countdown({ to, onEnd, className }: CountdownProps) {
  const left = secondsLeft(to, useNow());
  const ended = useRef<string>(undefined);

  useEffect(() => {
    if (left !== 0 || ended.current === to) return;
    ended.current = to;
    onEnd?.();
  }, [left, to, onEnd]);

  const days = Math.floor((left ?? 0) / 86400);
  const parts = [Math.floor(((left ?? 0) % 86400) / 3600), Math.floor(((left ?? 0) % 3600) / 60), (left ?? 0) % 60];
  const box = 'inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-rose-soft px-1 text-[13px] font-bold text-rose tabular-nums';
  return (
    <span role="timer" className={cn('inline-flex items-center gap-1', className)}>
      {days > 0 && <span className={cn(box, 'mr-1')}>{days}d</span>}
      {parts.map((part, i) => (
        <span key={i} className="inline-flex items-center gap-1">
          {i > 0 && (
            <span aria-hidden className="text-[13px] font-bold text-rose">
              :
            </span>
          )}
          <span className={box}>{left === null ? '--' : String(part).padStart(2, '0')}</span>
        </span>
      ))}
    </span>
  );
}
