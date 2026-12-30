'use client';

import type { ReactNode } from 'react';
import { secondsLeft, useNow } from '@/components/ui/countdown';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';

interface BigCountdownProps {
  /** ISO date. */
  to: string;
  hideWhenOver: boolean;
  className?: string;
  /** Title and button: the numbers stand between them. */
  children: [title: ReactNode, action: ReactNode];
}

/** Days, hours, minutes and seconds in large boxes. */
export function BigCountdown({ to, hideWhenOver, className, children: [title, action] }: BigCountdownProps) {
  const t = useT();
  const left = secondsLeft(to, useNow());
  if (left === 0 && hideWhenOver) return null;
  const parts = left === null ? null : [Math.floor(left / 86400), Math.floor((left % 86400) / 3600), Math.floor((left % 3600) / 60), left % 60];
  const units = [t('time.days'), t('time.hours'), t('time.minutes'), t('time.seconds')];
  return (
    <div className={cn('flex items-center gap-6 lg:gap-8', className)}>
      {title}
      <div role="timer" className="flex justify-center gap-2 sm:gap-3">
        {units.map((unit, i) => (
          <div key={unit} className="flex w-[68px] flex-col items-center rounded-xl bg-surface py-2.5 shadow-card sm:w-20 sm:py-3">
            <span className="text-2xl leading-none font-extrabold text-ink-950 tabular-nums sm:text-[32px]">{parts ? String(parts[i]).padStart(2, '0') : '--'}</span>
            <span className="mt-1.5 text-[11px] leading-none font-semibold text-ink-500 sm:text-xs">{unit}</span>
          </div>
        ))}
      </div>
      {action}
    </div>
  );
}
