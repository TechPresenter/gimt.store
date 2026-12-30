'use client';

import { Boxes, Mail, PackageCheck, School, Star, Undo2, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useAdmin } from '@/lib/admin/session';
import { cn } from '@/lib/cn';
import { number } from '@/lib/format';
import type { AdminMe, AdminResource } from '@/types/admin';

const TASKS: { count: keyof AdminMe['counts']; label: string; href: string; resource: AdminResource; Icon: LucideIcon }[] = [
  { count: 'orders_to_process', label: 'Orders to pack', href: '/admin/orders?status=to_pack', resource: 'orders', Icon: PackageCheck },
  { count: 'open_returns', label: 'Returns', href: '/admin/returns?status=open', resource: 'orders', Icon: Undo2 },
  { count: 'new_messages', label: 'New messages', href: '/admin/messages?status=new', resource: 'customers', Icon: Mail },
  { count: 'new_bulk_quotes', label: 'Bulk enquiries', href: '/admin/bulk-orders?status=new', resource: 'bulk_orders', Icon: School },
  { count: 'low_stock', label: 'Low in stock', href: '/admin/inventory?state=low', resource: 'inventory', Icon: Boxes },
  { count: 'pending_reviews', label: 'New reviews', href: '/admin/reviews', resource: 'reviews', Icon: Star },
];

type Can = ReturnType<typeof useAdmin>['can'];
export const hasTodo = (can: Can) => TASKS.some((task) => can(task.resource));

/** What is waiting for somebody, each with the way to it. */
export function Todo() {
  const { counts, can } = useAdmin();
  return (
    <ul aria-label="Waiting for you" className="grid grid-cols-2 overflow-hidden rounded-panel border border-panel-line bg-surface shadow-card sm:grid-cols-3 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none">
      {TASKS.filter((task) => can(task.resource)).map(({ count, label, href, Icon }) => (
        <li key={count} className="shadow-[0_0_0_1px_var(--color-line)]">
          <Link href={href} className="flex h-full items-center gap-3 px-4 py-3.5 transition-colors hover:bg-soft focus-visible:-outline-offset-2">
            <Icon size={20} aria-hidden className="shrink-0 text-accent" />
            <span className="min-w-0">
              <span className={cn('block text-[19px] leading-tight font-bold tabular-nums', counts[count] ? 'text-ink-950' : 'text-ink-500')}>{number(counts[count])}</span>
              <span className="block text-[13.5px] leading-tight text-ink-600">{label}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
