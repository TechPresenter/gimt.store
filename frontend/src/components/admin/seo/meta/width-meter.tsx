import { cn } from '@/lib/cn';

/** How much of the room in a search result a text fills. */
export function WidthMeter({ width, max, short }: { width: number; max: number; /** Below this part of the room there is space for more words. */ short: number }) {
  const [text, color] = !width ? ['Empty', 'bg-line'] : width > max ? ['Too long, the end is cut off', 'bg-rose'] : width < max * short ? ['Room for more words', 'bg-star'] : ['Good length', 'bg-mint'];
  return (
    <span className="flex items-center gap-2 text-xs text-ink-500">
      <span aria-hidden className="h-1.5 w-20 overflow-hidden rounded-full bg-tile-7">
        <span className={cn('block h-full rounded-full', color)} style={{ width: `${Math.min(100, (width / max) * 100)}%` }} />
      </span>
      {text}
    </span>
  );
}
