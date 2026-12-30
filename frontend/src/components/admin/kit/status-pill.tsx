import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { STATUS_SETS, type StatusSet } from '@/lib/admin/status';
import type { StatusInfo, Tone } from '@/lib/order-status';

const TONES: Record<Tone, string> = {
  brand: 'bg-brand-50 text-brand-700',
  blue: 'bg-tile-9 text-blue-ink',
  mint: 'bg-mint-soft text-mint-ink',
  amber: 'bg-orange-soft text-orange-ink',
  rose: 'bg-rose-soft text-rose-ink',
  gray: 'bg-tile-7 text-ink-600',
};

export function TonePill({ tone, className, children }: { tone: Tone; className?: string; children: ReactNode }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[13px] leading-4.5 font-semibold whitespace-nowrap', TONES[tone], className)}>{children}</span>;
}

interface StatusPillProps {
  /** order, payment, shipment, courier, return, quote, transaction, refund, product, stock, movement, vendor, purchase, review, message, account, subscriber, post; active, visible and yesNo for booleans. */
  set: StatusSet;
  value: string | boolean;
  className?: string;
}

/** <StatusPill set="order" value={row.status} /> */
export function StatusPill({ set, value, className }: StatusPillProps) {
  const info = (STATUS_SETS[set] as Record<string, StatusInfo>)[String(value)];
  return (
    <TonePill tone={info?.tone ?? 'gray'} className={className}>
      {info?.label ?? String(value).replaceAll('_', ' ')}
    </TonePill>
  );
}
