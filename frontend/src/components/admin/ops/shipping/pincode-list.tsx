'use client';

import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { FormField, SwitchField, TextField } from '@/components/admin/kit/form';
import { MoneyInput, NumberInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { SlideOverForm, usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { inr, plural } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import type { PincodeRule } from '@/types/admin';
import type { PincodeCheck } from '@/types/api';
import { Stacked } from '../shared';

const digits = (value: string) => value.replace(/\D/g, '').slice(0, 6);
const covers = (prefix: string) => (prefix.length === 6 ? 'Only this pincode' : `${prefix.padEnd(6, '0')} to ${prefix.padEnd(6, '9')}`);

export function PincodeList() {
  const { can } = useAdmin();
  const canEdit = can('shipping', 'edit');
  const confirm = useConfirm();
  const panel = usePanel<PincodeRule>();
  const list = useAdminList<PincodeRule>('/shipping/pincodes');

  const remove = (rule: PincodeRule) =>
    confirm({
      title: `Delete the rule for ${rule.label ?? rule.prefix}?`,
      text: 'The area gets normal delivery with cash on delivery and no extra charge, unless another rule covers it.',
      confirmLabel: 'Delete rule',
      danger: true,
      run: () => adminApi.del(`/shipping/pincodes/${rule.id}`).then(list.reload),
    });

  const columns: AdminColumn<PincodeRule>[] = [
    { key: 'prefix', header: 'Pincode', phone: 'title', cell: (r) => <Stacked note={covers(r.prefix)}><span className="font-semibold tabular-nums">{r.prefix.padEnd(6, 'x')}</span></Stacked> },
    { key: 'label', header: 'Area', cell: (r) => r.label ?? <span className="text-ink-500">No name</span> },
    { key: 'cod', header: 'Cash on delivery', cell: (r) => (!r.is_serviceable ? '–' : r.cod_available ? 'Yes' : 'No') },
    { key: 'charge', header: 'Extra charge', align: 'right', cell: (r) => (r.is_serviceable && r.extra_charge ? inr(r.extra_charge) : '–') },
    { key: 'days', header: 'Extra time', align: 'right', className: 'whitespace-nowrap', cell: (r) => (r.is_serviceable && r.extra_days ? plural(r.extra_days, 'day') : '–') },
    { key: 'status', header: 'Delivery', phone: 'aside', cell: (r) => <TonePill tone={r.is_serviceable ? 'mint' : 'rose'}>{r.is_serviceable ? 'We deliver' : 'No delivery'}</TonePill> },
  ];
  if (canEdit) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => (
        <div className="flex justify-end gap-1">
          <Button size="sm" variant="outline" icon={<Pencil size={14} />} onClick={() => panel.show(r)}>
            Edit
          </Button>
          <IconButton size="sm" variant="danger" label={`Delete the rule for ${r.prefix}`} icon={<Trash2 size={16} />} onClick={() => void remove(r)} />
        </div>
      ),
    });
  }
  const add = canEdit && (
    <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
      Add rule
    </Button>
  );

  return (
    <>
      <PageHeader title="Pincodes" actions={add} />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Card flush>
          <FilterBar list={list} search="Search by pincode or area" />
          <DataTable caption="Pincode rules" columns={columns} list={list} rowKey={(r) => r.id} empty={<EmptyState compact icon={<MapPin />} title="No rules" text="Every pincode gets normal delivery with cash on delivery." action={add} />} />
        </Card>
        {/* A changed rule must be asked again. */}
        <Checker key={JSON.stringify(list.rows)} />
      </div>
      <RulePanel key={panel.key} open={panel.open} onClose={panel.close} rule={panel.item} onSaved={list.reload} />
    </>
  );
}

function Checker() {
  const [pincode, setPincode] = useState('');
  const { data, error } = useApi<PincodeCheck>(pincode.length === 6 ? '/shipping/check' : null, { pincode });
  const result = pincode.length === 6 ? (error?.message ?? (data?.pincode === pincode ? data.message : null)) : null;
  return (
    <Card className="max-xl:order-first">
      <Field label="Test a pincode" hint="Shows what a customer sees for this pincode.">
        <Input inputMode="numeric" autoComplete="off" placeholder="194101" value={pincode} onChange={(e) => setPincode(digits(e.target.value))} />
      </Field>
      <p role="status" className={cn('text-sm', result && 'mt-3 rounded-xl px-3.5 py-2.5 text-ink-900', result && (data?.serviceable && !error ? 'bg-mint-soft' : 'bg-rose-soft'))}>
        {result}
      </p>
    </Card>
  );
}

function RulePanel({ open, onClose, rule, onSaved }: { open: boolean; onClose: () => void; rule: PincodeRule | null; onSaved: () => void }) {
  const form = useAdminForm({
    initial: { prefix: rule?.prefix ?? '', label: rule?.label ?? '', is_serviceable: rule?.is_serviceable ?? true, cod_available: rule?.cod_available ?? true, extra_charge: (rule?.extra_charge ?? 0) as number | null, extra_days: (rule?.extra_days ?? 0) as number | null },
    save: (values, saved) => (rule ? adminApi.put<PincodeRule>(`/shipping/pincodes/${rule.id}`, changes(saved, values)) : adminApi.post<PincodeRule>('/shipping/pincodes', values)),
    savedMessage: rule ? 'Rule saved' : 'Rule added',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  const { prefix, is_serviceable } = form.values;
  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title={rule ? 'Edit rule' : 'Add rule'} saveLabel={rule ? 'Save' : 'Add rule'}>
      <FormField form={form} name="prefix" label="Pincode or its first digits" required hint={prefix ? `${prefix.length === 6 ? 'Only this pincode' : `Covers ${covers(prefix)}`}. The longest matching rule wins.` : '194 covers all pincodes from 194000 to 194999.'}>
        {(f) => <Input inputMode="numeric" autoComplete="off" value={f.value} disabled={f.disabled} onChange={(e) => f.onChange(digits(e.target.value))} />}
      </FormField>
      <TextField form={form} name="label" label="Name of the area" maxLength={100} placeholder="Ladakh" hint="Only you see this." />
      <div className="grid gap-4 border-t border-line pt-4">
        <SwitchField form={form} name="is_serviceable" label="We deliver to this area" />
        {is_serviceable && (
          <>
            <SwitchField form={form} name="cod_available" label="Cash on delivery is possible" />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField form={form} name="extra_charge" label="Extra charge" hint="Added to every delivery, also free ones.">{(f) => <MoneyInput {...f} />}</FormField>
              <FormField form={form} name="extra_days" label="Extra time">{(f) => <NumberInput {...f} unit="days" />}</FormField>
            </div>
          </>
        )}
      </div>
    </SlideOverForm>
  );
}
