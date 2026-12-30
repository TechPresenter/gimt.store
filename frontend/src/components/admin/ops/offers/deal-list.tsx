'use client';

import { BadgePercent, Pencil, Plus, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ProductLine, ProductPicker } from '@/components/admin/kit/entity-picker';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { FormField, SwitchField, TextField } from '@/components/admin/kit/form';
import { DateTimeInput, MoneyInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { SlideOverForm, usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { addDays, today } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { date, inr, percent } from '@/lib/format';
import type { AdminDeal } from '@/types/admin';
import { Stacked } from '../shared';
import { PeriodPill } from './period';

const off = (price: number, base: number) => (base > price ? percent(Math.round((1 - price / base) * 100)) : null);

export function DealList() {
  const { can } = useAdmin();
  const canEdit = can('offers', 'edit');
  const confirm = useConfirm();
  const panel = usePanel<AdminDeal>({ newFromUrl: true });
  const list = useAdminList<AdminDeal>('/deals', { defaults: { sort: 'current' } });

  const remove = (deal: AdminDeal) =>
    confirm({
      title: `Delete the deal on ${deal.product.name}?`,
      text: `The product costs ${inr(deal.product.price)} again. Past orders stay as they are.`,
      confirmLabel: 'Delete deal',
      danger: true,
      run: () => adminApi.del(`/deals/${deal.id}`).then(list.reload),
    });

  const columns: AdminColumn<AdminDeal>[] = [
    { key: 'product', header: 'Product', phone: 'title', cell: (d) => <ProductLine name={d.product.name} sku={d.title} image={d.product.image} /> },
    {
      key: 'price',
      header: 'Deal price',
      align: 'right',
      cell: (d) => (
        <Stacked note={d.deal_price < d.product.price ? `instead of ${inr(d.product.price)}` : <span className="text-rose">Not below the selling price</span>}>
          <b className="font-semibold">{inr(d.deal_price)}</b>
        </Stacked>
      ),
    },
    { key: 'off', header: 'Below MRP', align: 'right', from: 'lg', cell: (d) => off(d.deal_price, d.product.mrp) ?? '–' },
    { key: 'dates', header: 'Runs', className: 'whitespace-nowrap', cell: (d) => <Stacked note={d.renews_daily && 'Countdown ends every midnight'}>{date(d.starts_at)} to {date(d.ends_at)}</Stacked> },
    { key: 'status', header: 'Status', phone: 'aside', cell: (d) => <span className="flex flex-wrap gap-1.5 max-md:flex-col max-md:items-end"><PeriodPill offer={d} />{d.is_deal_of_day && <TonePill tone="brand">Deal of the Day</TonePill>}</span> },
  ];
  if (canEdit) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      cell: (d) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" icon={<Pencil size={14} />} onClick={() => panel.show(d)}>
            Edit
          </Button>
          <IconButton size="sm" variant="danger" label={`Delete the deal on ${d.product.name}`} icon={<Trash2 size={16} />} onClick={() => void remove(d)} />
        </div>
      ),
    });
  }
  const add = canEdit && (
    <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
      Add deal
    </Button>
  );

  return (
    <>
      <PageHeader title="Deals" actions={add} />
      <Card flush>
        <FilterBar list={list} search="Search by product, SKU or title" />
        <DataTable caption="Deals" columns={columns} list={list} rowKey={(d) => d.id} empty={<EmptyState compact icon={<BadgePercent />} title="No deals yet" text="Pick a product and a price. It appears on the offers page with a countdown." action={add} />} />
      </Card>
      {canEdit && <DealPanel key={panel.key} open={panel.open} onClose={panel.close} deal={panel.item} onSaved={list.reload} />}
    </>
  );
}

function DealPanel({ open, onClose, deal, onSaved }: { open: boolean; onClose: () => void; deal: AdminDeal | null; onSaved: () => void }) {
  const form = useAdminForm({
    initial: {
      product_id: (deal?.product ?? null) as { id: number; name: string; image: string | null; mrp: number | null; price: number | null } | null,
      title: deal?.title ?? '',
      deal_price: (deal?.deal_price ?? null) as number | null,
      starts_at: (deal?.starts_at ?? `${today()}T00:00:00+05:30`) as string | null,
      ends_at: (deal?.ends_at ?? `${addDays(today(), 7)}T23:59:00+05:30`) as string | null,
      is_deal_of_day: deal?.is_deal_of_day ?? false,
      renews_daily: deal?.renews_daily ?? false,
      is_active: deal?.is_active ?? true,
    },
    check: (values) => ({ ...(values.product_id ? {} : { product_id: 'Choose a product.' }), ...(values.deal_price ? {} : { deal_price: 'Enter the deal price.' }) }) as Record<string, string>,
    save: (values, saved) => {
      const { product_id: product, ...body } = deal ? changes(saved, values) : values;
      const input = { ...body, product_id: product?.id };
      return deal ? adminApi.put<AdminDeal>(`/deals/${deal.id}`, input) : adminApi.post<AdminDeal>('/deals', input);
    },
    savedMessage: deal ? 'Deal saved' : 'Deal added',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  const { product_id: product, deal_price: price } = form.values;

  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title={deal ? 'Edit deal' : 'Add deal'} saveLabel={deal ? 'Save' : 'Add deal'}>
      <FormField form={form} name="product_id" label="Product" required>
        {(f) => <ProductPicker {...f} />}
      </FormField>
      <FormField form={form} name="deal_price" label="Deal price" required hint={product?.price ? `Selling price ${inr(product.price)}${product.mrp ? `, MRP ${inr(product.mrp)}` : ''}` : undefined}>
        {(f) => <MoneyInput {...f} />}
      </FormField>
      {product?.price && price ? (
        price < product.price ? (
          <Alert tone="success">
            Customers pay {inr(price)} and save {inr(Math.round((product.price - price) * 100) / 100)}
            {product.mrp && off(price, product.mrp) ? `. The price tag shows ${off(price, product.mrp)} off the MRP.` : '.'}
          </Alert>
        ) : (
          <Alert tone="warning">The deal price must be lower than the selling price.</Alert>
        )
      ) : null}
      <TextField form={form} name="title" label="Title" maxLength={120} placeholder="Study lamp week" hint="Optional. Shown above the product on the offers page." />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField form={form} name="starts_at" label="Starts" required>{(f) => <DateTimeInput {...f} />}</FormField>
        <FormField form={form} name="ends_at" label="Ends" required>{(f) => <DateTimeInput {...f} />}</FormField>
      </div>
      <div className="grid gap-4 border-t border-line pt-4">
        <SwitchField form={form} name="is_deal_of_day" label="Deal of the Day" hint="Shown big on the homepage. Only one can run at a time." />
        <SwitchField form={form} name="renews_daily" label="Countdown ends every midnight" hint="The clock starts again each day until the end date" />
        <SwitchField form={form} name="is_active" label="Active" />
      </div>
    </SlideOverForm>
  );
}
