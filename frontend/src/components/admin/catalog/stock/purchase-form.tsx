'use client';

import { Ban, PackageCheck, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable } from '@/components/admin/kit/data-table';
import { EntityPicker, ProductSearch, type PickedProduct } from '@/components/admin/kit/entity-picker';
import { Form, FormField, FormLayout, FormSection, SaveBar, TextField, TextareaField } from '@/components/admin/kit/form';
import { DateInput, MoneyInput, NumberInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { adminApi } from '@/lib/admin/api';
import { today } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { changes, useAdminForm, type AdminForm } from '@/lib/admin/use-admin-form';
import { date, dateTime, inr, number, plural } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { InventoryRow, Purchase } from '@/types/admin';

interface Item {
  product_id: number;
  name: string;
  sku: string;
  qty: number | null;
  unit_cost: number | null;
}
interface Values {
  vendor_id: number | null;
  bill_number: string | null;
  purchase_date: string | null;
  note: string | null;
  items: Item[];
}

const CRUMBS = [{ label: 'Purchases', href: '/admin/purchases' }];
const round = (value: number) => Math.round(value * 100) / 100;
const totalOf = (items: Item[]) => round(items.reduce((sum, item) => sum + (item.qty ?? 0) * (item.unit_cost ?? 0), 0));

const valuesOf = (purchase: Purchase): Values => ({
  vendor_id: purchase.vendor.id,
  bill_number: purchase.bill_number,
  purchase_date: purchase.purchase_date,
  note: purchase.note,
  items: purchase.items ?? [],
});

const bodyOf = ({ items, ...values }: Values) => ({ ...values, items: items.map(({ product_id, qty, unit_cost }) => ({ product_id, qty, unit_cost })) });

function problemsOf({ vendor_id, purchase_date, items }: Values): Record<string, string> {
  const problems: Record<string, string> = {};
  if (vendor_id === null) problems.vendor_id = 'Choose the vendor.';
  if (!purchase_date) problems.purchase_date = 'Enter the date of the bill.';
  if (!items.length) problems.items = 'Add at least one product.';
  items.forEach((item, i) => {
    if (!item.qty) problems[`items.${i}.qty`] = 'Enter a quantity.';
    if (item.unit_cost === null) problems[`items.${i}.unit_cost`] = 'Enter the cost.';
  });
  return problems;
}

export function PurchaseNew() {
  return (
    <>
      <PageHeader title="New purchase" crumbs={CRUMBS} />
      <PurchaseForm purchase={null} />
    </>
  );
}

export function PurchaseDetail({ id }: { id: string }) {
  const purchase = useAdminData<Purchase>(`/purchases/${id}`);
  const { can } = useAdmin();
  return (
    <Loaded of={purchase} backHref="/admin/purchases">
      {(data) => (
        <>
          <PageHeader title={data.purchase_number} crumbs={CRUMBS} description={`${data.vendor.company}, ${date(data.purchase_date)}`} badge={<StatusPill set="purchase" value={data.status} />} />
          {data.status === 'draft' && can('vendors', 'edit') ? <PurchaseForm key={data.id} purchase={data} onChange={purchase.setData} /> : <PurchaseView purchase={data} />}
        </>
      )}
    </Loaded>
  );
}

function PurchaseForm({ purchase, onChange }: { purchase: Purchase | null; onChange?: (purchase: Purchase) => void }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { can, refresh } = useAdmin();
  const form: AdminForm<Values> = useAdminForm<Values, Purchase>({
    initial: purchase ? valuesOf(purchase) : { vendor_id: null, bill_number: null, purchase_date: today(), note: null, items: [] },
    check: problemsOf,
    save: (values, saved) => (purchase ? adminApi.put<Purchase>(`/purchases/${purchase.id}`, changes(bodyOf(saved), bodyOf(values))) : adminApi.post<Purchase>('/purchases', bodyOf(values))),
    savedMessage: purchase ? 'Purchase saved' : 'Draft saved. Receive it when the goods arrive.',
    onSaved: (saved) => {
      if (!purchase) return router.replace(`/admin/purchases/${saved.id}`);
      form.reset(valuesOf(saved));
      onChange?.(saved);
    },
  });
  const { items } = form.values;
  const pieces = items.reduce((sum, item) => sum + (item.qty ?? 0), 0);
  const setItem = (id: number, change: (item: Item) => Partial<Item>) => form.set('items', (current) => current.map((item) => (item.product_id === id ? { ...item, ...change(item) } : item)));

  /** Starts with the last cost price, which only the stock list knows. */
  async function add(product: PickedProduct) {
    const { id, name, sku, cost_price } = product;
    form.set('items', (current) => [...current, { product_id: id, name, sku, qty: 1, unit_cost: cost_price }]);
    if (cost_price !== null || !can('inventory')) return;
    const { data } = await adminApi.list<InventoryRow>(`/inventory${toQuery({ q: sku, per_page: 10 })}`).catch(() => ({ data: [] as InventoryRow[] }));
    const last = data.find((row) => row.product_id === id)?.cost_price ?? null;
    setItem(id, (item) => ({ unit_cost: item.unit_cost ?? last }));
  }

  async function receive() {
    if (!purchase) return;
    let received: Purchase | null = null;
    const done = await confirm({
      title: `Receive ${purchase.purchase_number}?`,
      text: `${plural(pieces, 'piece')} are added to the stock and the cost prices are updated. After that the purchase cannot be changed.`,
      confirmLabel: 'Receive stock',
      run: async () => {
        received = await adminApi.post<Purchase>(`/purchases/${purchase.id}/receive`);
      },
    });
    if (!done || !received) return;
    toast.success('Stock added');
    refresh();
    onChange?.(received);
  }

  async function cancel() {
    if (!purchase) return;
    let cancelled: Purchase | null = null;
    const done = await confirm({
      title: `Cancel ${purchase.purchase_number}?`,
      text: 'The stock stays as it is. A cancelled purchase cannot be opened again.',
      confirmLabel: 'Cancel purchase',
      danger: true,
      run: async () => {
        cancelled = await adminApi.post<Purchase>(`/purchases/${purchase.id}/cancel`);
      },
    });
    if (!done || !cancelled) return;
    form.reset();
    toast.success('Purchase cancelled');
    onChange?.(cancelled);
  }

  const aside = (
    <FormSection title="Summary">
      <dl className="space-y-2.5 text-sm">
        <Line label="Products" value={number(items.length)} />
        <Line label="Pieces" value={number(pieces)} />
        <div className="flex items-baseline justify-between border-t border-line pt-3">
          <dt className="font-semibold text-ink-900">Total</dt>
          <dd className="text-xl font-extrabold text-ink-900">{inr(totalOf(items))}</dd>
        </div>
      </dl>
      {purchase ? (
        <>
          <Button icon={<PackageCheck size={17} />} disabled={form.dirty || form.saving} onClick={() => void receive()}>
            Receive stock
          </Button>
          <p className="text-[13px] text-ink-500">{form.dirty ? 'Save your changes first.' : 'When the goods have arrived and you have counted them.'}</p>
        </>
      ) : (
        <p className="text-[13px] text-ink-500">Save the draft first. You can receive the goods in the next step.</p>
      )}
    </FormSection>
  );

  return (
    <Form form={form}>
      <FormLayout aside={aside}>
        <FormSection title="Bill" columns={2}>
          <FormField form={form} name="vendor_id" label="Vendor" required hint="Only approved vendors can be chosen.">
            {(f) => <EntityPicker {...f} type="vendor" required />}
          </FormField>
          <FormField form={form} name="purchase_date" label="Date" required>
            {(f) => <DateInput {...f} max={today()} />}
          </FormField>
          <TextField form={form} name="bill_number" label="Bill number" maxLength={60} hint="As printed on the supplier's bill. You can add it later." />
          <TextareaField form={form} name="note" label="Note" rows={2} maxLength={500} />
        </FormSection>
        <FormSection title="Products" help="Enter the cost without GST: it becomes the cost price, which the profit is worked out from. The GST of the bill is then missing in the total and in the open balance of the vendor. Digital products do not need stock.">
          <ProductSearch label="Add a product" placeholder="Add a product: search by name, SKU or ISBN" exclude={items.map((item) => item.product_id)} onPick={(product) => void add(product)} />
          {form.errors.items && (
            <p role="alert" className="text-[13px] font-medium text-rose">
              {form.errors.items}
            </p>
          )}
          {items.length > 0 && (
            <ul aria-label="Products of this purchase" className="divide-y divide-line rounded-xl border border-line">
              {items.map((item, i) => (
                <li key={item.product_id} className="grid grid-cols-2 items-start gap-3 p-3.5 lg:grid-cols-[minmax(0,1fr)_7.5rem_9rem_7rem_2.25rem]">
                  <div className="min-w-0 max-lg:col-span-2 lg:pt-1">
                    <p className="font-semibold text-ink-900">{item.name}</p>
                    <p className="text-xs text-ink-500">{item.sku}</p>
                    {form.errors[`items.${i}.product_id`] && (
                      <p role="alert" className="mt-1 text-[13px] font-medium text-rose">
                        {form.errors[`items.${i}.product_id`]}
                      </p>
                    )}
                  </div>
                  <Field label="Quantity" error={form.errors[`items.${i}.qty`]}>
                    <NumberInput value={item.qty} onChange={(qty) => setItem(item.product_id, () => ({ qty }))} unit="pcs" />
                  </Field>
                  <Field label="Cost per piece" error={form.errors[`items.${i}.unit_cost`]}>
                    <MoneyInput value={item.unit_cost} onChange={(unit_cost) => setItem(item.product_id, () => ({ unit_cost }))} />
                  </Field>
                  <p className="lg:text-right">
                    <span className="mb-1.5 block text-[13px] font-semibold text-ink-900">Amount</span>
                    <span className="flex min-h-11 items-center font-semibold text-ink-900 lg:justify-end">{inr(totalOf([item]))}</span>
                  </p>
                  <IconButton size="sm" variant="danger" label={`Remove ${item.name}`} icon={<Trash2 size={16} />} onClick={() => form.set('items', (current) => current.filter((other) => other.product_id !== item.product_id))} className="justify-self-end max-lg:self-end lg:mt-7" />
                </li>
              ))}
            </ul>
          )}
        </FormSection>
      </FormLayout>
      <SaveBar form={form} always={!purchase} saveLabel={purchase ? 'Save changes' : 'Save draft'}>
        {purchase && (
          <Button variant="ghost" size="sm" className="text-rose! hover:bg-rose-soft!" icon={<Ban size={16} />} onClick={() => void cancel()}>
            Cancel purchase
          </Button>
        )}
      </SaveBar>
    </Form>
  );
}

function PurchaseView({ purchase }: { purchase: Purchase }) {
  const items = purchase.items ?? [];
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <Card flush>
        <DataTable
          caption="Products of this purchase"
          rows={items}
          rowKey={(item) => item.product_id}
          columns={[
            {
              key: 'name',
              header: 'Product',
              phone: 'title',
              cell: (item) => (
                <>
                  <span className="font-semibold text-ink-900">{item.name}</span>
                  <span className="block text-xs font-normal text-ink-500">{item.sku}</span>
                </>
              ),
            },
            { key: 'qty', header: 'Quantity', align: 'right', cell: (item) => number(item.qty) },
            { key: 'cost', header: 'Cost per piece', align: 'right', cell: (item) => inr(item.unit_cost) },
            { key: 'amount', header: 'Amount', align: 'right', cell: (item) => <span className="font-semibold text-ink-900">{inr(round(item.qty * item.unit_cost))}</span> },
          ]}
        />
        <p className="flex items-baseline justify-end gap-6 border-t border-line px-4 py-3">
          Total <span className="text-xl font-extrabold text-ink-900">{inr(purchase.total)}</span>
        </p>
      </Card>
      <FormSection title="Details">
        <dl className="space-y-2.5 text-sm">
          <Line label="Vendor" value={purchase.vendor.company} />
          <Line label="Bill number" value={purchase.bill_number ?? 'Not entered'} />
          <Line label="Date" value={date(purchase.purchase_date)} />
          {purchase.received_at && <Line label="Received" value={dateTime(purchase.received_at)} />}
        </dl>
        {purchase.note && <p className="rounded-xl bg-soft p-3 text-sm whitespace-pre-line">{purchase.note}</p>}
        {purchase.status === 'received' && (
          <>
            <Alert tone="info">The pieces are in stock. If the count was wrong, correct it under Stock levels.</Alert>
            <Button variant="outline" href={`/admin/inventory/movements?q=${purchase.purchase_number}`}>
              See the stock history
            </Button>
          </>
        )}
      </FormSection>
    </div>
  );
}

const Line = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-4">
    <dt>{label}</dt>
    <dd className="text-right font-semibold text-ink-900">{value}</dd>
  </div>
);
