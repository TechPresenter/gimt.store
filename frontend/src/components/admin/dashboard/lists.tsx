'use client';

import { Boxes, PackageOpen, ShoppingCart, Trophy } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { useAdmin } from '@/lib/admin/session';
import { inr, number, percent } from '@/lib/format';
import type { AdminOrderRow, DashboardData } from '@/types/admin';
import { ChartCard } from '../kit/chart-card';
import { DataTable, type AdminColumn } from '../kit/data-table';
import { StatusPill } from '../kit/status-pill';

const ORDER_COLUMNS: AdminColumn<AdminOrderRow>[] = [
  {
    key: 'number',
    header: 'Order',
    phone: 'title',
    cell: (order) => (
      <Link href={`/admin/orders/${order.id}`} className="font-medium text-ink-950 hover:text-brand-700 hover:underline">
        #{order.order_number}
      </Link>
    ),
  },
  {
    key: 'customer',
    header: 'Customer',
    cell: (order) => <span className="block max-w-48 truncate">{order.customer.name}</span>,
  },
  { key: 'amount', header: 'Amount', phone: 'aside', cell: (order) => inr(order.grand_total) },
  { key: 'status', header: 'Status', phone: 'aside', cell: (order) => <StatusPill set="order" value={order.status} /> },
];

export function RecentOrders({ orders }: { orders: AdminOrderRow[] }) {
  return (
    <ChartCard title="Recent orders" icon={<ShoppingCart />} viewAll="/admin/orders" flush>
      <DataTable caption="Recent orders" columns={ORDER_COLUMNS} rows={orders} rowKey={(order) => order.id} empty={<EmptyState compact icon={<ShoppingCart />} title="No orders yet" text="New orders appear here at once." />} />
    </ChartCard>
  );
}

export function BestSellers({ products }: { products: DashboardData['best_sellers'] }) {
  const { can } = useAdmin();
  const open = can('products');
  return (
    <ChartCard title="Best sellers" icon={<Trophy />} viewAll={open ? '/admin/products?sort=best_selling' : undefined} flush>
      {products.length ? (
        <ul className="px-2 pb-2">
          {products.map((product) => {
            const row = (
              <>
                <MediaImage src={product.image} alt="" width={40} height={44} className="h-11 w-10 shrink-0 rounded-md object-contain" />
                <span className="min-w-0 flex-1 truncate text-sm text-ink-900">{product.name}</span>
                <span title={`${inr(product.revenue)} revenue`} className="shrink-0 text-sm text-ink-600 tabular-nums">
                  {number(product.sold)} sold
                </span>
              </>
            );
            const classes = 'flex items-center gap-3 rounded-lg px-3 py-1.5';
            return (
              <li key={product.id}>
                {open ? (
                  <Link href={`/admin/products/${product.id}`} className={`${classes} transition-colors hover:bg-soft`}>
                    {row}
                  </Link>
                ) : (
                  <div className={classes}>{row}</div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact icon={<Trophy />} title="No sales in this period" text="The products sold most often are listed here." />
      )}
    </ChartCard>
  );
}

const STOCK = [
  { key: 'in_stock', label: 'In stock', color: '#14b84e', href: '/admin/inventory?state=in' },
  { key: 'low_stock', label: 'Low stock', color: '#f9a11b', href: '/admin/inventory?state=low' },
  { key: 'out_of_stock', label: 'Out of stock', color: '#ef2b35', href: '/admin/inventory?state=out' },
  { key: 'digital', label: 'Digital products', color: 'var(--chart-1)', href: '/admin/products?type=digital' },
] as const;

export function InventoryStatus({ inventory }: { inventory: DashboardData['inventory'] }) {
  const { can } = useAdmin();
  return (
    <ChartCard title="Stock" icon={<Boxes />} viewAll={can('inventory') ? '/admin/inventory' : undefined} flush>
      {inventory.total ? (
        <ul className="grid flex-1 auto-rows-fr divide-y divide-line border-t border-line">
          {STOCK.map((row) => {
            const count = inventory[row.key];
            const share = (count / inventory.total) * 100;
            const label = (
              <span className="flex items-center gap-3 text-sm text-ink-900">
                <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: row.color }} />
                {row.label}
              </span>
            );
            const allowed = can(row.key === 'digital' ? 'products' : 'inventory');
            return (
              <li key={row.key} className="flex min-h-11 items-center gap-3 px-5 py-2">
                {allowed ? (
                  <Link href={row.href} className="hover:underline">
                    {label}
                  </Link>
                ) : (
                  label
                )}
                <span className="ml-auto text-sm font-semibold text-ink-950 tabular-nums">{number(count)}</span>
                <span className="w-12 text-right text-[13px] text-ink-500 tabular-nums">{percent(share, 0)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact icon={<PackageOpen />} title="No products yet" text="Stock levels appear here after you add products." />
      )}
    </ChartCard>
  );
}
