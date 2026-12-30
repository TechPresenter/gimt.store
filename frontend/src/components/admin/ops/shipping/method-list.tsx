'use client';

import { Pencil, Plus, Trash2, Truck } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FormField, SwitchField, TextField } from '@/components/admin/kit/form';
import { MoneyInput, NumberInput, SlugInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { SlideOverForm, usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { inr, number } from '@/lib/format';
import { slugify } from '@/lib/admin/slug';
import type { AdminShippingMethod } from '@/types/admin';
import { Stacked } from '../shared';

const weight = (grams: number) => (grams >= 1000 ? `${number(grams / 1000)} kg` : `${number(grams)} g`);
const days = (m: Pick<AdminShippingMethod, 'eta_min_days' | 'eta_max_days'>) => (m.eta_min_days === m.eta_max_days ? `${m.eta_min_days} days` : `${m.eta_min_days} to ${m.eta_max_days} days`);

export function MethodList() {
  const { can } = useAdmin();
  const canEdit = can('shipping', 'edit');
  const confirm = useConfirm();
  const panel = usePanel<AdminShippingMethod>();
  const list = useAdminList<AdminShippingMethod>('/shipping/methods', { perPage: 100 });

  const remove = (method: AdminShippingMethod) =>
    confirm({
      title: `Delete ${method.name}?`,
      text: 'Customers can no longer choose it. Past orders keep its name. To pause it, switch it off instead.',
      confirmLabel: 'Delete method',
      danger: true,
      run: () => adminApi.del(`/shipping/methods/${method.id}`).then(list.reload),
    });

  const columns: AdminColumn<AdminShippingMethod>[] = [
    { key: 'name', header: 'Method', phone: 'title', cell: (m) => <Stacked note={m.description}><span className="font-medium">{m.name}</span></Stacked> },
    { key: 'charge', header: 'Charge', cell: (m) => <Stacked note={m.per_500g_charge > 0 && `then ${inr(m.per_500g_charge)} per 500 g`}>{m.base_charge ? `${inr(m.base_charge)} up to ${weight(m.base_weight_grams)}` : `Free up to ${weight(m.base_weight_grams)}`}</Stacked> },
    { key: 'free', header: 'Free delivery', cell: (m) => (m.free_above === null ? <span className="text-ink-500">Never</span> : m.free_above ? `From ${inr(m.free_above)}` : 'Always') },
    { key: 'eta', header: 'Delivery time', className: 'whitespace-nowrap', cell: days },
    { key: 'status', header: 'Status', phone: 'aside', cell: (m) => <TonePill tone={m.is_active ? 'mint' : 'gray'}>{m.is_active ? 'Active' : 'Switched off'}</TonePill> },
  ];
  if (canEdit) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      cell: (m) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" icon={<Pencil size={14} />} onClick={() => panel.show(m)}>
            Edit
          </Button>
          {m.code !== 'standard' && <IconButton size="sm" variant="danger" label={`Delete ${m.name}`} icon={<Trash2 size={16} />} onClick={() => void remove(m)} />}
        </div>
      ),
    });
  }
  const add = canEdit && (
    <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
      Add method
    </Button>
  );

  return (
    <>
      <PageHeader title="Delivery methods" actions={add} />
      <Card flush>
        <DataTable caption="Delivery methods" columns={columns} list={list} rowKey={(m) => m.id} className="[&>:first-child]:rounded-t-card" empty={<EmptyState compact icon={<Truck />} title="No delivery methods" action={add} />} />
      </Card>
      <p className="mt-3 text-[13px] text-ink-500">Extra charges for remote areas are added on the pincodes page.</p>
      <MethodPanel key={panel.key} open={panel.open} onClose={panel.close} method={panel.item} next={(list.rows?.length ?? 0) + 1} onSaved={list.reload} />
    </>
  );
}

/** Charge for a parcel of this weight, worked out as the checkout does. */
function chargeFor(grams: number, base: number, baseWeight: number, per500: number): number {
  return base + Math.ceil(Math.max(0, grams - baseWeight) / 500) * per500;
}

interface MethodPanelProps {
  open: boolean;
  onClose: () => void;
  method: AdminShippingMethod | null;
  next: number;
  onSaved: () => void;
}

function MethodPanel({ open, onClose, method, next, onSaved }: MethodPanelProps) {
  const form = useAdminForm({
    initial: {
      code: method?.code ?? '',
      name: method?.name ?? '',
      description: method?.description ?? '',
      base_charge: (method?.base_charge ?? null) as number | null,
      base_weight_grams: (method?.base_weight_grams ?? 1000) as number | null,
      per_500g_charge: (method?.per_500g_charge ?? 0) as number | null,
      free_above: (method?.free_above ?? null) as number | null,
      eta_min_days: (method?.eta_min_days ?? null) as number | null,
      eta_max_days: (method?.eta_max_days ?? null) as number | null,
      sort_order: (method?.sort_order ?? next) as number | null,
      is_active: method?.is_active ?? true,
    },
    save: (values, saved) =>
      method
        ? adminApi.put<AdminShippingMethod>(`/shipping/methods/${method.id}`, changes(saved, values))
        : adminApi.post<AdminShippingMethod>('/shipping/methods', { ...values, code: values.code || slugify(values.name) }),
    savedMessage: method ? 'Delivery method saved' : 'Delivery method added',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  const { base_charge, base_weight_grams, per_500g_charge, free_above } = form.values;
  const ready = base_charge !== null && base_weight_grams !== null;

  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title={method ? `Edit ${method.name}` : 'Add delivery method'} saveLabel={method ? 'Save' : 'Add method'}>
      <TextField form={form} name="name" label="Name" required maxLength={80} placeholder="Express Delivery" />
      <TextField form={form} name="description" label="Description" maxLength={200} placeholder="Delivered in 1 to 3 days." hint="Shown below the name at checkout." />
      {method?.code !== 'standard' && (
        <FormField form={form} name="code" label="Short name" hint="Used inside orders. It is made from the name.">
          {(f) => <SlugInput {...f} from={form.values.name} prefix="" />}
        </FormField>
      )}
      <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
        <FormField form={form} name="base_charge" label="Charge" required hint="0 = free.">{(f) => <MoneyInput {...f} />}</FormField>
        <FormField form={form} name="base_weight_grams" label="Covers up to" required>{(f) => <NumberInput {...f} unit="g" />}</FormField>
        <FormField form={form} name="per_500g_charge" label="Each further 500 g">{(f) => <MoneyInput {...f} />}</FormField>
        <FormField form={form} name="free_above" label="Free from order value" hint={method?.code === 'standard' ? 'Also shown all over the store. Empty = never free.' : 'Empty = never free.'}>{(f) => <MoneyInput {...f} />}</FormField>
      </div>
      {ready && (
        <p role="status" className="rounded-xl bg-soft px-4 py-3 text-sm text-ink-900">
          A parcel of 500 g costs {inr(chargeFor(500, base_charge, base_weight_grams, per_500g_charge ?? 0))}, one of 3 kg costs {inr(chargeFor(3000, base_charge, base_weight_grams, per_500g_charge ?? 0))}.{free_above !== null && ` Free for orders of ${inr(free_above)} or more.`}
        </p>
      )}
      <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
        <FormField form={form} name="eta_min_days" label="Fastest" required>{(f) => <NumberInput {...f} unit="days" />}</FormField>
        <FormField form={form} name="eta_max_days" label="Slowest" required>{(f) => <NumberInput {...f} unit="days" />}</FormField>
        <FormField form={form} name="sort_order" label="Position">{(f) => <NumberInput {...f} />}</FormField>
      </div>
      <SwitchField form={form} name="is_active" label="Active" hint="Customers can choose it at checkout" />
    </SlideOverForm>
  );
}
