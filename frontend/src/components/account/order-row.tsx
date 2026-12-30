import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { OrderCard } from '@/types/api';
import { StatusBadge } from '@/components/ui/badge';
import { MediaImage } from '@/components/ui/media-image';
import { date, inr, plural } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_METHOD } from '@/lib/order-status';
import { routes } from '@/lib/urls';

/** One order in a list; the whole row opens it. */
export function OrderRow({ order }: { order: OrderCard }) {
  const [first, ...rest] = order.items;
  return (
    <li className="relative flex items-center gap-4 px-4 py-4 transition-colors hover:bg-soft sm:px-5">
      <div className="relative shrink-0">
        <MediaImage src={first?.image} alt="" width={64} height={64} className="size-16 rounded-lg border border-line bg-white object-contain p-1" />
        {rest.length > 0 && <span className="absolute -right-1.5 -bottom-1.5 rounded-full border border-line bg-surface px-1.5 text-[11px] font-bold text-ink-900">+{rest.length}</span>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <Link href={routes.order(order.order_number)} className="font-semibold text-ink-900 after:absolute after:inset-0">
            {order.order_number}
          </Link>
          <StatusBadge of={ORDER_STATUS[order.status]} />
        </p>
        <p className="mt-1 truncate text-[13px]">{first?.name}</p>
        <p className="mt-0.5 text-xs text-ink-500">
          {date(order.created_at)} · {plural(order.item_count, 'item')} · {PAYMENT_METHOD[order.payment_method]}
        </p>
      </div>
      <span className="shrink-0 font-bold text-ink-950 tabular-nums">{inr(order.grand_total)}</span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-500 max-sm:hidden" />
    </li>
  );
}
