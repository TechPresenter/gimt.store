'use client';

import { Pause, Play } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface MarqueeProps {
  label: string;
  /** Seconds for one round. */
  seconds: number;
  children: ReactNode;
  className?: string;
}

/** One line that moves slowly to the left without an end. Stops under the pointer, with the button, and for people who want no motion. */
export function Marquee({ label, seconds, children, className }: MarqueeProps) {
  const [paused, setPaused] = useState(false);
  const half = 'flex min-w-1/2 shrink-0 items-center justify-around gap-10 pr-10';
  return (
    <div role="group" aria-label={label} className={cn('group/marquee relative', className)}>
      <div className="overflow-hidden mask-x-from-[calc(100%-2.5rem)] mask-x-to-100% motion-reduce:scrollbar-none motion-reduce:overflow-x-auto">
        <div
          className="flex w-max min-w-[200%] animate-marquee group-focus-within/marquee:[animation-play-state:paused] group-hover/marquee:[animation-play-state:paused] motion-reduce:min-w-full motion-reduce:animate-none"
          style={{ '--round': `${seconds}s`, animationPlayState: paused ? 'paused' : undefined } as React.CSSProperties}
        >
          <ul className={half}>{children}</ul>
          <ul aria-hidden inert className={cn(half, 'motion-reduce:hidden')}>
            {children}
          </ul>
        </div>
      </div>
      <button
        type="button"
        aria-label={paused ? 'Start the moving line' : 'Stop the moving line'}
        onClick={() => setPaused(!paused)}
        className={cn('absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-ink-900 shadow-card transition-opacity group-hover/marquee:opacity-100 focus-visible:opacity-100 motion-reduce:hidden', !paused && 'opacity-0')}
      >
        {paused ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
      </button>
    </div>
  );
}
