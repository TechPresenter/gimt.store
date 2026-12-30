import { ArrowRight, CircleAlert, CircleCheck, Lightbulb, TriangleAlert, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';

export type InsightTone = 'good' | 'info' | 'warn' | 'bad';
export interface Insight {
  key?: string;
  tone: InsightTone;
  title: string;
  text?: string;
  /** Page of the panel, or a full address that opens in a new tab. */
  href?: string | null;
  /** On the link; "Open" by default. */
  action?: string;
}

const TONES: Record<InsightTone, { Icon: LucideIcon; look: string; word: string }> = {
  good: { Icon: CircleCheck, look: 'bg-mint-soft text-mint-ink', word: 'Good' },
  info: { Icon: Lightbulb, look: 'bg-tile-9 text-blue-ink', word: 'Worth knowing' },
  warn: { Icon: TriangleAlert, look: 'bg-amber-soft text-amber-ink', word: 'Attention' },
  bad: { Icon: CircleAlert, look: 'bg-rose-soft text-rose-ink', word: 'Important' },
};

/** What the numbers say in words, or what to do next. Put it in <ChartCard flush>. */
export const InsightList = ({ label, items, className }: { label: string; items: Insight[]; className?: string }) => (
  <ul aria-label={label} className={cn('@container divide-y divide-line border-t border-line', className)}>
    {items.map(({ key, tone, title, text, href, action = 'Open' }) => {
      const { Icon, look, word } = TONES[tone];
      const link = 'inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[13px] @max-md:ml-9 font-semibold text-accent-ink transition-colors hover:bg-brand-50';
      return (
        <li key={key ?? title} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4.5 py-3">
          <span className={cn('flex size-8.5 shrink-0 items-center justify-center self-start rounded-[10px]', look)}>
            <Icon size={17} aria-label={word} />
          </span>
          <span className="min-w-0 flex-1 basis-52">
            <span className="block text-[14px] leading-snug font-semibold text-ink-950">{title}</span>
            {text && <span className="mt-0.5 block text-[13px] leading-snug text-ink-600">{text}</span>}
          </span>
          {href &&
            (href.startsWith('/') ? (
              <Link href={href} aria-label={`${action}: ${title}`} className={link}>
                {action} <ArrowRight size={14} aria-hidden />
              </Link>
            ) : (
              <a href={href} target="_blank" rel="noreferrer" aria-label={`${action}: ${title} (opens in a new tab)`} className={link}>
                {action} <ArrowRight size={14} aria-hidden />
              </a>
            ))}
        </li>
      );
    })}
  </ul>
);
