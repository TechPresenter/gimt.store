'use client';

import { FileUp, Package, Plus, School, Tag, Zap, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { Level } from '@/lib/admin/nav';
import { useAdmin } from '@/lib/admin/session';
import type { AdminResource } from '@/types/admin';
import { ChartCard } from '../kit/chart-card';

const ACTIONS: { title: string; href: string; resource: AdminResource; level: Level; Icon: LucideIcon; look: string }[] = [
  { title: 'Add a product', href: '/admin/products/new', resource: 'products', level: 'edit', Icon: Plus, look: 'bg-brand-50 text-brand-700' },
  { title: 'Update stock', href: '/admin/inventory', resource: 'inventory', level: 'view', Icon: Package, look: 'bg-teal-soft text-teal-ink' },
  { title: 'Create a coupon', href: '/admin/coupons?new=1', resource: 'offers', level: 'edit', Icon: Tag, look: 'bg-mint-soft text-mint-ink' },
  { title: 'Upload an e-book', href: '/admin/ebooks?new=1', resource: 'books', level: 'edit', Icon: FileUp, look: 'bg-orange-soft text-orange-ink' },
  { title: 'Bulk orders', href: '/admin/bulk-orders', resource: 'bulk_orders', level: 'view', Icon: School, look: 'bg-rose-soft text-rose-ink' },
];

type Can = ReturnType<typeof useAdmin>['can'];
const allowed = (can: Can) => ACTIONS.filter((action) => can(action.resource, action.level));
export const hasQuickActions = (can: Can) => allowed(can).length > 0;

export function QuickActions() {
  const { can } = useAdmin();
  return (
    <ChartCard title="Quick actions" icon={<Zap />}>
      <ul className="grid gap-2">
        {allowed(can).map(({ title, href, Icon, look }) => (
          <li key={href}>
            <Link href={href} className="flex items-center gap-3 rounded-xl border border-line p-2 pr-3 text-sm font-semibold text-ink-950 transition-colors hover:border-brand-300 hover:bg-soft">
              <span aria-hidden className={`flex size-9 shrink-0 items-center justify-center rounded-[10px] ${look}`}>
                <Icon size={18} />
              </span>
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </ChartCard>
  );
}
