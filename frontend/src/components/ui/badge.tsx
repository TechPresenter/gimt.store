import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { StatusInfo, Tone } from '@/lib/order-status';
import { SmartLink } from './smart-link';

const TONES: Record<Tone, string> = {
  brand: 'bg-brand-50 text-brand-700',
  blue: 'bg-tile-9 text-blue-ink',
  mint: 'bg-mint-soft text-mint-ink',
  amber: 'bg-amber-soft text-amber-ink',
  rose: 'bg-rose-soft text-rose-ink',
  gray: 'bg-tile-7 text-ink-600',
};

export function Badge({ tone = 'brand', icon, className, children }: { tone?: Tone; icon?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <span data-badge={tone} className={cn('inline-flex items-center gap-1 rounded-badge px-2 py-0.5 text-xs leading-4.5 font-semibold whitespace-nowrap', TONES[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

/** <StatusBadge of={ORDER_STATUS[order.status]} /> */
export const StatusBadge = ({ of: { label, tone }, className }: { of: StatusInfo; className?: string }) => (
  <Badge tone={tone} className={className}>
    {label}
  </Badge>
);

/** Red counter on an icon. Renders nothing for 0 unless showZero. */
export function CountBadge({ count, showZero, className }: { count: number; showZero?: boolean; className?: string }) {
  if (!count && !showZero) return null;
  return (
    <span className={cn('flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-badge px-1 text-[10px] leading-none font-bold text-white', className)}>
      {count > 99 ? '99+' : count}
    </span>
  );
}

interface PillProps {
  href?: string;
  onClick?: () => void;
  active?: boolean;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Rounded chip: exam links, active filters, quick choices. */
export function Pill({ href, onClick, active, icon, className, children }: PillProps) {
  const classes = cn(
    'inline-flex min-h-[30px] shrink-0 items-center gap-1.5 rounded-full border px-4 py-1 text-[13px] font-medium whitespace-nowrap transition-colors',
    active ? 'border-brand-600 bg-brand-600 text-on-brand' : 'border-line bg-surface text-ink-900 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700',
    className,
  );
  const content = (
    <>
      {icon}
      {children}
    </>
  );
  if (href) {
    return (
      <SmartLink href={href} aria-current={active ? 'page' : undefined} className={classes}>
        {content}
      </SmartLink>
    );
  }
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={classes}>
      {content}
    </button>
  );
}
