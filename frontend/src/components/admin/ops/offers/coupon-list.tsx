'use client';

import { CopyPlus, EllipsisVertical, Pencil, Plus, Power, TicketPercent, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { Dropdown } from '@/components/ui/dropdown';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { date, inr, number } from '@/lib/format';
import type { AdminCoupon } from '@/types/admin';
import { Stacked } from '../shared';
import { CouponPanel } from './coupon-panel';
import { couponSentence, discountText } from './coupon-text';
import { PeriodPill } from './period';

/** What the panel starts with: a saved coupon, or a copy of one without its id. */
export type CouponDraft = Omit<AdminCoupon, 'id'> & { id: number | null };

export function CouponList() {
  const { can } = useAdmin();
  const canEdit = can('offers', 'edit');
  const toast = useToast();
  const confirm = useConfirm();
  const panel = usePanel<CouponDraft>({ newFromUrl: true });
  const list = useAdminList<AdminCoupon>('/coupons', { filters: ['kind'], defaults: { sort: 'newest' } });

  async function toggle(coupon: AdminCoupon) {
    try {
      const saved = await adminApi.put<AdminCoupon>(`/coupons/${coupon.id}`, { is_active: !coupon.is_active });
      list.setRows((rows) => rows.map((row) => (row.id === saved.id ? saved : row)));
      toast.success(`${coupon.code} switched ${saved.is_active ? 'on' : 'off'}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  const remove = (coupon: AdminCoupon) =>
    confirm({
      title: `Delete ${coupon.code}?`,
      text: 'Customers can no longer use it. A coupon that was used before can only be switched off, so that your accounts stay complete.',
      confirmLabel: 'Delete coupon',
      danger: true,
      run: () => adminApi.del(`/coupons/${coupon.id}`).then(list.reload),
    });

  const columns: AdminColumn<AdminCoupon>[] = [
    {
      key: 'code',
      header: 'Code',
      phone: 'title',
      sort: 'code',
      cell: (c) => (
        <Stacked note={c.title}>
          <span className="inline-flex flex-wrap items-center gap-0.5">
            <span className="rounded-md border border-dashed border-brand-300 bg-brand-50 px-2 py-0.5 font-mono text-[13px] font-bold tracking-wide whitespace-nowrap text-brand-800">{c.code}</span>
            <CopyButton text={c.code} className="min-h-7! px-1.5!" />
            {c.is_personal && <TonePill tone="blue">Personal</TonePill>}
          </span>
        </Stacked>
      ),
    },
    {
      key: 'discount',
      header: 'Discount',
      cell: (c) => (
        <Stacked note={[c.category_name, c.min_subtotal > 0 && `from ${inr(c.min_subtotal)}`, c.first_order_only && 'first order'].filter(Boolean).join(' · ')}>
          <span className="font-medium">{discountText(c)}</span>
        </Stacked>
      ),
    },
    { key: 'used', header: 'Used', align: 'right', sort: 'most_used', cell: (c) => <span className="whitespace-nowrap">{number(c.used_count)}{c.usage_limit !== null && <span className="text-ink-500"> of {number(c.usage_limit)}</span>}</span> },
    { key: 'given', header: 'Discount given', align: 'right', from: 'xl', cell: (c) => inr(c.discount_given) },
    { key: 'ends', header: 'Valid until', from: 'lg', className: 'whitespace-nowrap', cell: (c) => (c.ends_at ? date(c.ends_at) : <span className="text-ink-500">No end</span>) },
    { key: 'public', header: 'Shown to', from: 'xl', cell: (c) => (c.is_public ? 'Everybody' : 'Only with the code') },
    { key: 'status', header: 'Status', phone: 'aside', cell: (c) => (c.usage_limit !== null && c.used_count >= c.usage_limit && c.is_active ? <TonePill tone="amber">Used up</TonePill> : <PeriodPill offer={c} />) },
  ];
  if (canEdit) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      cell: (c) => (
        <div className="flex items-center justify-end gap-1">
          <Button size="sm" variant="outline" icon={<Pencil size={14} />} onClick={() => panel.show(c)}>
            Edit
          </Button>
          <Dropdown
            align="end"
            label={`More for ${c.code}`}
            triggerClass={buttonClass({ variant: 'ghost', size: 'sm' }, 'px-2!')}
            trigger={<EllipsisVertical size={18} aria-hidden />}
            items={[
              { label: c.is_active ? 'Switch off' : 'Switch on', icon: <Power size={17} />, onSelect: () => void toggle(c) },
              { label: 'Make a copy', icon: <CopyPlus size={17} />, onSelect: () => panel.show({ ...c, id: null, code: '' }) },
              null,
              { label: 'Delete', icon: <Trash2 size={17} />, danger: true, onSelect: () => void remove(c) },
            ]}
          />
        </div>
      ),
    });
  }

  const add = canEdit && (
    <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
      Add coupon
    </Button>
  );

  return (
    <>
      <PageHeader title="Coupons" actions={add} />
      <Card flush>
        <FilterBar list={list} search="Search by code or title" filters={[{ name: 'kind', label: 'Kind of coupon', all: list.search.trim() ? 'All coupons' : 'Shop coupons', options: [{ value: 'personal', label: 'Personal coupons' }] }]} />
        {list.filters.kind === 'personal' && <p className="border-b border-line px-4 py-3 text-[13px] text-ink-500">E-mail flows make these coupons, one for each person. The code works once. Unused ones are deleted 90 days after they end.</p>}
        <DataTable caption="Coupons" columns={columns} list={list} rowKey={(c) => c.id} rowClass={(c) => !c.is_active && 'opacity-70'} empty={<EmptyState compact icon={<TicketPercent />} title="No coupons yet" text={`For example: ${couponSentence({ type: 'percent', value: 10, max_discount: 200, min_subtotal: 499, first_order_only: false, per_user_limit: null, usage_limit: null, starts_at: null, ends_at: null }, null)}`} action={add} />} />
      </Card>
      {canEdit && <CouponPanel key={panel.key} open={panel.open} onClose={panel.close} coupon={panel.item} onSaved={list.reload} />}
    </>
  );
}
