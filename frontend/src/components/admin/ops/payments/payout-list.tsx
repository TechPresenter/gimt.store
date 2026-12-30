'use client';

import { Banknote, Plus, Trash2 } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { FormField, SelectField, TextareaField, TextField } from '@/components/admin/kit/form';
import { DateInput, MoneyInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { SlideOverForm, usePanel } from '@/components/admin/kit/slide-over';
import { ErrorState } from '@/components/admin/kit/states';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { today } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { date, inr } from '@/lib/format';
import type { Purchase, Vendor, VendorPayout } from '@/types/admin';
import { Stacked } from '../shared';

const METHODS = ['Bank transfer', 'UPI', 'Cheque', 'Cash', 'Card'];

export function PayoutList() {
  const { can } = useAdmin();
  const canEdit = can('payments', 'edit');
  const options = useAdminOptions();
  const confirm = useConfirm();
  const panel = usePanel<number>();
  const vendors = useAdminData<Vendor[]>(can('vendors') ? '/vendors' : null, { sort: 'company', per_page: 100 });
  const list = useAdminList<VendorPayout, unknown, 'vendor_id' | 'from' | 'to'>('/payouts', { filters: ['vendor_id', 'from', 'to'] });

  const reload = () => {
    list.reload();
    vendors.reload();
  };
  const remove = (payout: VendorPayout) =>
    confirm({
      title: 'Delete this payout?',
      text: `${inr(payout.amount)} to ${payout.vendor.company} on ${date(payout.paid_on)}. Only the record is deleted, no money moves. The amount counts as still to pay again.`,
      confirmLabel: 'Delete payout',
      danger: true,
      run: () => adminApi.del(`/payouts/${payout.id}`).then(reload),
    });

  const columns: AdminColumn<VendorPayout>[] = [
    { key: 'vendor', header: 'Vendor', phone: 'title', cell: (p) => <Stacked note={p.note}><span className="font-medium">{p.vendor.company}</span></Stacked> },
    { key: 'purchase', header: 'Purchase', cell: (p) => p.purchase_number ?? <span className="text-ink-500">On account</span> },
    { key: 'method', header: 'Method', cell: (p) => <Stacked note={p.reference}>{p.method}</Stacked> },
    { key: 'date', header: 'Paid on', className: 'whitespace-nowrap', cell: (p) => date(p.paid_on) },
    { key: 'amount', header: 'Amount', align: 'right', phone: 'aside', cell: (p) => <b className="font-semibold">{inr(p.amount)}</b> },
  ];
  if (canEdit) columns.push({ key: 'actions', header: '', align: 'right', cell: (p) => <IconButton size="sm" variant="danger" label={`Delete the payout to ${p.vendor.company} of ${date(p.paid_on)}`} icon={<Trash2 size={16} />} onClick={() => void remove(p)} /> });
  const add = canEdit && (
    <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
      Record payout
    </Button>
  );

  return (
    <>
      <PageHeader title="Vendor payouts" actions={add} />
      <div className="grid gap-4">
        {can('vendors') && <Balances vendors={vendors} onPay={canEdit ? panel.show : undefined} />}
        <Card flush>
          <FilterBar list={list} search="Search by vendor, reference or note" filters={[{ name: 'vendor_id', label: 'Vendor', all: 'All vendors', options: options.select('vendor') }]} dates>
            <ExportButton<VendorPayout>
              name="payouts"
              list={list}
              columns={[['Paid on', (p) => date(p.paid_on)], ['Vendor', (p) => p.vendor.company], ['Purchase', (p) => p.purchase_number], ['Amount', (p) => p.amount], ['Method', (p) => p.method], ['Reference', (p) => p.reference], ['Note', (p) => p.note]]}
            />
          </FilterBar>
          <DataTable caption="Payouts" columns={columns} list={list} rowKey={(p) => p.id} empty={<EmptyState compact icon={<Banknote />} title="No payouts yet" text="Record every payment to a supplier, so that the open balance stays right." action={add} />} />
        </Card>
      </div>
      <PayoutPanel
        key={panel.key}
        open={panel.open}
        onClose={panel.close}
        vendorId={panel.item}
        balances={vendors.data}
        onSaved={() => {
          reload();
          panel.close();
        }}
      />
    </>
  );
}

function Balances({ vendors, onPay }: { vendors: { data: Vendor[] | null; error: { message: string } | null; reload: () => void }; onPay?: (vendorId: number) => void }) {
  const rows = vendors.data?.filter((vendor) => vendor.purchased_total || vendor.paid_total).sort((a, b) => b.balance_due - a.balance_due);
  if (vendors.error) {
    return (
      <Card>
        <ErrorState message={vendors.error.message} onRetry={vendors.reload} />
      </Card>
    );
  }
  if (!rows?.length) return null;
  const due = rows.reduce((sum, vendor) => sum + vendor.balance_due, 0);
  const columns: AdminColumn<Vendor>[] = [
    { key: 'vendor', header: 'Vendor', phone: 'title', cell: (v) => <span className="font-medium">{v.company}</span> },
    { key: 'bought', header: 'Bought', align: 'right', cell: (v) => inr(v.purchased_total) },
    { key: 'paid', header: 'Paid', align: 'right', cell: (v) => inr(v.paid_total) },
    { key: 'due', header: 'Still to pay', align: 'right', phone: 'aside', cell: (v) => <b className="font-semibold">{v.balance_due < 0 ? `${inr(-v.balance_due)} advance` : v.balance_due ? inr(v.balance_due) : 'Nothing'}</b> },
  ];
  if (onPay) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      cell: (v) =>
        v.balance_due > 0 && (
          <Button size="sm" variant="outline" onClick={() => onPay(v.id)}>
            Record payout
          </Button>
        ),
    });
  }
  return (
    <ChartCard title="Open balances" description={due > 0 ? `${inr(due)} still to pay in total` : 'Everything is paid'} flush>
      <DataTable caption="Balance of each vendor" columns={columns} rows={rows} rowKey={(v) => v.id} />
    </ChartCard>
  );
}

interface PayoutPanelProps {
  open: boolean;
  onClose: () => void;
  vendorId: number | null;
  balances: Vendor[] | null;
  onSaved: () => void;
}

/** Received purchases of the vendor that are not fully paid, with the open amount. */
function useOpenPurchases(vendorId: string) {
  const { can } = useAdmin();
  const query = { vendor_id: vendorId, per_page: 100 };
  const purchases = useAdminData<Purchase[]>(vendorId && can('vendors') ? '/purchases' : null, { ...query, status: 'received' });
  const payouts = useAdminData<VendorPayout[]>(vendorId ? '/payouts' : null, query);
  if (!vendorId || !purchases.data || !payouts.data) return [];
  return purchases.data
    .filter((purchase) => String(purchase.vendor.id) === vendorId)
    .map((purchase) => ({ ...purchase, open: Math.round((purchase.total - (payouts.data ?? []).reduce((sum, payout) => (payout.purchase_number === purchase.purchase_number ? sum + payout.amount : sum), 0)) * 100) / 100 }))
    .filter((purchase) => purchase.open > 0);
}

function PayoutPanel({ open, onClose, vendorId, balances, onSaved }: PayoutPanelProps) {
  const options = useAdminOptions();
  const form = useAdminForm({
    initial: { vendor_id: vendorId ? String(vendorId) : '', purchase_id: '', amount: null as number | null, paid_on: today() as string | null, method: METHODS[0] ?? '', reference: '', note: '' },
    check: (values) => ({ ...(values.vendor_id ? {} : { vendor_id: 'Choose the vendor.' }), ...(values.amount ? {} : { amount: 'Enter the amount.' }) }) as Record<string, string>,
    save: ({ vendor_id, purchase_id, ...values }) => adminApi.post<VendorPayout>('/payouts', { ...values, vendor_id: Number(vendor_id), purchase_id: purchase_id ? Number(purchase_id) : null }),
    savedMessage: 'Payout recorded',
    onSaved,
  });
  const { vendor_id, purchase_id } = form.values;
  const purchases = useOpenPurchases(vendor_id);
  const balance = balances?.find((vendor) => String(vendor.id) === vendor_id)?.balance_due;
  const max = purchases.find((purchase) => String(purchase.id) === purchase_id)?.open ?? (balance && balance > 0 ? balance : null);

  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title="Record payout" description="Writes down a payment you have already made. No money is sent." saveLabel="Record payout">
      <FormField form={form} name="vendor_id" label="Vendor" required hint={balance !== undefined ? (balance > 0 ? `${inr(balance)} is still to be paid.` : 'Nothing is open. This becomes an advance.') : undefined}>
        {(f) => <Select value={f.value} disabled={f.disabled} placeholder="Choose a vendor" options={options.select('vendor')} onChange={(e) => form.patch({ vendor_id: e.target.value, purchase_id: '' })} />}
      </FormField>
      {purchases.length > 0 && <SelectField form={form} name="purchase_id" label="For purchase" hint="Optional. Leave it on “On account” for a general payment." options={[{ value: '', label: 'On account' }, ...purchases.map((purchase) => ({ value: String(purchase.id), label: `${purchase.purchase_number}, ${date(purchase.purchase_date)}: ${inr(purchase.open)} open` }))]} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          form={form}
          name="amount"
          label="Amount"
          required
          aside={
            max !== null && form.values.amount !== max && (
              <Button variant="ghost" size="sm" className="-my-2" onClick={() => form.set('amount', max)}>
                All {inr(max)}
              </Button>
            )
          }
        >
          {(f) => <MoneyInput {...f} />}
        </FormField>
        <FormField form={form} name="paid_on" label="Paid on" required>
          {(f) => <DateInput {...f} max={today()} />}
        </FormField>
        <SelectField form={form} name="method" label="Method" required options={METHODS} />
        <TextField form={form} name="reference" label="Reference" maxLength={100} placeholder="UTR or cheque number" />
      </div>
      <TextareaField form={form} name="note" label="Note" rows={2} max={300} />
    </SlideOverForm>
  );
}
