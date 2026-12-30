'use client';

import { Info } from 'lucide-react';
import { Popover } from '@/components/ui/popover';
import { cn } from '@/lib/cn';

/** Small "i" beside a number or title that explains it. Opens with a click, so that it works on a phone too. */
export const Hint = ({ label, text, className }: { label: string; text: string; className?: string }) => (
  <Popover
    label={`What is “${label}”?`}
    iconOnly
    triggerClass={cn('relative inline-flex size-4.5 shrink-0 items-center justify-center rounded-full align-middle text-ink-500/70 transition-colors after:absolute after:-inset-2 hover:text-brand-700', className)}
    trigger={<Info size={14} aria-hidden />}
    panelClass="w-64"
  >
    {() => <p className="p-3 text-[13px] leading-snug font-normal text-ink-900">{text}</p>}
  </Popover>
);
