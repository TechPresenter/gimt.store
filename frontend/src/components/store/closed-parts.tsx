'use client';

import { DoorClosed } from 'lucide-react';
import { Countdown } from '@/components/ui/countdown';

/** Counts down to the end of the notice, then looks whether the shop is open. */
export const BackIn = ({ until }: { until: string }) => (
  <p className="mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-sm font-semibold text-ink-900 lg:justify-start">
    We open again in <Countdown to={until} onEnd={() => location.reload()} />
  </p>
);

/** Above every page while the shop is closed: only the team and people who come back from a payment get this far. */
export const ClosedNote = () => (
  <p role="status" className="flex items-center justify-center gap-2 bg-ink-950 px-4 py-2 text-center text-[13px] font-semibold text-surface">
    <DoorClosed size={16} aria-hidden className="shrink-0" /> The shop is closed for visitors at the moment.
  </p>
);
