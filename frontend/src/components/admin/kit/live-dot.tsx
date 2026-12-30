import { cn } from '@/lib/cn';

/** Pulsing dot for things that happen right now. Decoration: say "live" beside it. */
export const LiveDot = ({ className }: { className?: string }) => (
  <span aria-hidden className={cn('relative inline-flex size-2.5 shrink-0', className)}>
    <span className="absolute inset-0 animate-ping rounded-full bg-mint opacity-50" />
    <span className="relative size-full rounded-full bg-mint" />
  </span>
);
