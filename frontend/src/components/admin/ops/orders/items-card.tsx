'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { TonePill } from '@/components/admin/kit/status-pill';
import { MediaImage } from '@/components/ui/media-image';
import { useAdmin } from '@/lib/admin/session';
import { cn } from '@/lib/cn';
import { inr, percent, plural } from '@/lib/format';
import type { AdminOrderDetail } from '@/types/admin';

const Row = ({ label, children, strong }: { label: ReactNode; children: ReactNode; strong?: boolean }) => (
  <div className={cn('flex justify-between gap-6', strong && 'border-t border-line pt-2 text-base font-bold text-ink-950')}>
    <dt>{label}</dt>
    <dd className={cn(!strong && 'font-medium text-ink-900')}>{children}</dd>
  </div>
);

export function ItemsCard({ order }: { order: AdminOrderDetail }) {
  const { can } = useAdmin();
  const units = order.items.reduce((sum, item) => sum + item.qty, 0);
  return (
    <ChartCard title="Items" description={`${plural(order.items.length, 'product')}, ${plural(units, 'unit')}`} flush>
      <ul className="divide-y divide-line border-t border-line">
        {order.items.map((item) => (
          <li key={item.id} className="flex gap-3.5 px-4 py-3">
            <MediaImage src={item.image} alt="" width={56} height={56} className="size-14 shrink-0 rounded-lg border border-line bg-white object-contain" />
            <div className="min-w-0 flex-1">
              {item.product_id && can('products') ? (
                <Link href={`/admin/products/${item.product_id}`} className="line-clamp-2 font-semibold text-ink-900 hover:text-brand-700 hover:underline">
                  {item.name}
                </Link>
              ) : (
                <p className="line-clamp-2 font-semibold text-ink-900">{item.name}</p>
              )}
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-500">
                {item.sku}
                {item.gst_rate > 0 && <span>GST {percent(item.gst_rate, 2)}</span>}
                {item.type === 'digital' && <TonePill tone="brand" className="py-0! text-xs!">Digital</TonePill>}
                {item.returned_qty > 0 && <TonePill tone="gray" className="py-0! text-xs!">{item.returned_qty} returned</TonePill>}
              </p>
            </div>
            <div className="shrink-0 text-right text-sm">
              <p className="font-semibold text-ink-900">{inr(item.line_total)}</p>
              <p className="text-xs text-ink-500">
                {inr(item.price)} × {item.qty}
              </p>
              {item.discount > 0 && <p className="text-xs text-mint-ink">{inr(item.discount)} coupon</p>}
            </div>
          </li>
        ))}
      </ul>
      <dl className="ml-auto grid w-full max-w-sm gap-2 border-t border-line p-4 text-sm sm:border-0 sm:pt-3">
        <Row label="Items">{inr(order.subtotal)}</Row>
        {order.coupon_discount > 0 && <Row label={`Coupon ${order.coupon_code ?? ''}`}>{inr(-order.coupon_discount)}</Row>}
        {order.address && <Row label={`Delivery${order.shipping_method ? ` (${order.shipping_method})` : ''}`}>{order.shipping_total ? inr(order.shipping_total) : 'Free'}</Row>}
        {order.cod_fee > 0 && <Row label="Cash on delivery fee">{inr(order.cod_fee)}</Row>}
        <Row label="Total" strong>
          {inr(order.grand_total)}
        </Row>
        {order.tax_total > 0 && <Row label="GST included">{inr(order.tax_total)}</Row>}
        {order.refunded_total > 0 && <Row label="Refunded">{inr(-order.refunded_total)}</Row>}
      </dl>
    </ChartCard>
  );
}
