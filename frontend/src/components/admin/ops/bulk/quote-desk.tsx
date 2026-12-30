'use client';

import { Send } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { ProductSearch } from '@/components/admin/kit/entity-picker';
import { Form, FormField, TextareaField } from '@/components/admin/kit/form';
import { DateInput, MoneyInput, NumberInput, RowsInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { addDays, today } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { STATUS_SETS } from '@/lib/admin/status';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { errorMessage } from '@/lib/api-client';
import { date, dateTime, inr, number } from '@/lib/format';
import { readablePhone } from '@/lib/phone';
import type { AdminQuote } from '@/types/admin';
import type { QuoteStatus } from '@/types/api';
import { ContactButtons, Facts } from '../shared';
import { QUOTE_KINDS } from './names';

export function QuotePage({ id }: { id: number }) {
  const quote = useAdminData<AdminQuote>(`/bulk-quotes/${id}`);
  return (
    <Loaded of={quote} backHref="/admin/bulk-orders">
      {(data) => <QuoteDesk key={data.id} quote={data} onChange={quote.setData} />}
    </Loaded>
  );
}

interface QuoteProps {
  quote: AdminQuote;
  onChange: (quote: AdminQuote) => void;
}

/** The useful next steps of each status. Quoting happens by sending the quotation. */
const STEPS: Record<QuoteStatus, { to: QuoteStatus; label: string; primary?: boolean; ask?: string }[]> = {
  new: [{ to: 'reviewing', label: 'Start review', primary: true }, { to: 'closed', label: 'Close' }],
  reviewing: [{ to: 'closed', label: 'Close' }],
  quoted: [{ to: 'accepted', label: 'Mark as accepted', primary: true, ask: 'Use this when the customer agreed by phone or e-mail. Online, the customer accepts in the account.' }, { to: 'rejected', label: 'Mark as declined' }],
  accepted: [{ to: 'fulfilled', label: 'Mark as fulfilled', primary: true, ask: 'Use this when everything is delivered and invoiced.' }, { to: 'reviewing', label: 'Reopen' }],
  fulfilled: [{ to: 'closed', label: 'Close' }],
  rejected: [{ to: 'reviewing', label: 'Reopen' }, { to: 'closed', label: 'Close' }],
  closed: [{ to: 'reviewing', label: 'Reopen' }],
};

/** The API does not take a new quotation in these. */
const SETTLED: QuoteStatus[] = ['accepted', 'fulfilled', 'closed'];

function QuoteDesk({ quote, onChange }: QuoteProps) {
  const { can, refresh } = useAdmin();
  const canEdit = can('bulk_orders', 'edit');
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<QuoteStatus | null>(null);

  async function move(to: QuoteStatus) {
    onChange(await adminApi.patch<AdminQuote>(`/bulk-quotes/${quote.id}`, { status: to }));
    toast.success(`Marked as ${STATUS_SETS.quote[to].label.toLowerCase()}`);
    refresh();
  }
  async function choose({ to, label, ask }: { to: QuoteStatus; label: string; ask?: string }) {
    if (ask) return void (await confirm({ title: `${label}?`, text: ask, confirmLabel: label, run: () => move(to) }));
    setBusy(to);
    await move(to).catch((error: unknown) => toast.error(errorMessage(error)));
    setBusy(null);
  }

  return (
    <>
      <PageHeader
        title={quote.institution_name}
        crumbs={[{ label: 'Bulk orders', href: '/admin/bulk-orders' }]}
        description={`${quote.quote_number} · ${QUOTE_KINDS[quote.kind]} · received on ${dateTime(quote.created_at)}`}
        badge={<StatusPill set="quote" value={quote.status} />}
        actions={
          canEdit &&
          STEPS[quote.status].map((step) => (
            <Button key={step.to} variant={step.primary ? 'primary' : 'outline'} loading={busy === step.to} disabled={!!busy} onClick={() => void choose(step)}>
              {step.label}
            </Button>
          ))
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="grid min-w-0 gap-4">
          <ChartCard title="What they need">
            <p className="text-[15px] leading-relaxed whitespace-pre-line text-ink-900">{quote.requirement}</p>
            <dl className="mt-4 grid gap-3 border-t border-line pt-4 text-sm sm:grid-cols-3">
              {[
                ['Quantity', quote.estimated_qty !== null ? `${number(quote.estimated_qty)} units` : 'Not given'],
                ['Budget', quote.budget !== null ? inr(quote.budget) : 'Not given'],
                ['Needed by', quote.needed_by ? date(quote.needed_by) : 'Not given'],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-ink-500">{label}</dt>
                  <dd className="font-semibold text-ink-900">{value}</dd>
                </div>
              ))}
            </dl>
          </ChartCard>
          {canEdit && !SETTLED.includes(quote.status) ? <QuotationForm key={quote.quoted_amount} quote={quote} onChange={onChange} /> : <Quotation quote={quote} />}
        </div>
        <div className="grid min-w-0 gap-4 md:max-xl:grid-cols-2">
          <ChartCard title="Contact">
            <Facts
              className="mb-4"
              rows={[
                ['Name', quote.contact_name],
                ['Role', quote.designation],
                ['Type', quote.institution_type],
                ['E-mail', <span key="email" className="break-all">{quote.email}</span>],
                ['Phone', readablePhone(quote.phone)],
                ['Place', [quote.city, quote.state, quote.pincode].filter(Boolean).join(', ')],
                ['GSTIN', quote.gstin],
              ]}
            />
            <ContactButtons email={quote.email} phone={quote.phone} subject={`Your enquiry ${quote.quote_number}`} />
          </ChartCard>
          <QuoteNote quote={quote} onChange={onChange} />
        </div>
      </div>
    </>
  );
}

interface Line {
  product_id: number | null;
  description: string;
  qty: number | null;
  quoted_price: number | null;
}

const lineTotal = (line: Line) => Math.round((line.qty ?? 0) * (line.quoted_price ?? 0) * 100) / 100;
const sumOf = (lines: Line[]) => Math.round(lines.reduce((sum, line) => sum + lineTotal(line), 0) * 100) / 100;

function QuotationForm({ quote, onChange }: QuoteProps) {
  const { refresh } = useAdmin();
  const start: Line[] = quote.items.map(({ product_id, description, qty, quoted_price }) => ({ product_id, description, qty, quoted_price }));
  const form = useAdminForm({
    initial: {
      items: start,
      quoted_amount: quote.quoted_amount ?? (sumOf(start) || null),
      quote_valid_until: (quote.quote_valid_until && quote.quote_valid_until >= today() ? quote.quote_valid_until : addDays(today(), 15)) as string | null,
      quote_message: quote.quote_message ?? '',
    },
    check: (values) => {
      const errors: Record<string, string> = {};
      if (values.items.some((line) => !line.description.trim() || !line.qty)) errors.items = 'Every line needs a description and a quantity.';
      if (!values.quoted_amount) errors.quoted_amount = 'Enter the total of the quotation.';
      return errors;
    },
    save: (values) => adminApi.post<AdminQuote>(`/bulk-quotes/${quote.id}/send`, values),
    savedMessage: `Quotation sent to ${quote.email}`,
    onSaved: (saved) => {
      onChange(saved);
      refresh();
    },
  });
  const { items, quoted_amount } = form.values;
  const sum = sumOf(items);

  /** The total follows the lines until somebody enters another one, e.g. with a rounding or freight. */
  function setItems(next: Line[]) {
    form.patch({ items: next, ...((quoted_amount === null || quoted_amount === sum) && { quoted_amount: sumOf(next) || null }) });
  }

  return (
    <ChartCard title={quote.quoted_amount === null ? 'Quotation' : 'Send a new quotation'} description={quote.quoted_amount === null ? 'Price each line, then send it by e-mail' : `The last one was ${inr(quote.quoted_amount)}`}>
      <Form form={form}>
        <div className="grid gap-4">
          <FormField form={form} name="items" label="Lines">
            {() => (
              <RowsInput<Line> value={items} onChange={setItems} blank={{ product_id: null, description: '', qty: 1, quoted_price: null }} noun="line" max={200} disabled={form.saving}>
                {(line, update, i) => (
                  <div className="grid grid-cols-2 gap-2 max-2xl:rounded-xl max-2xl:border max-2xl:border-line max-2xl:p-3 md:grid-cols-[6rem_8.5rem_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1fr)_6rem_8.5rem_7rem] md:items-center">
                    <Input aria-label={`Description of line ${i + 1}`} placeholder="Description" maxLength={255} value={line.description} disabled={form.saving} onChange={(e) => update({ ...line, description: e.target.value })} className="max-2xl:col-span-full" />
                    <NumberInput label={`Quantity of line ${i + 1}`} placeholder="Qty" value={line.qty} disabled={form.saving} onChange={(qty) => update({ ...line, qty })} />
                    <MoneyInput label={`Price per unit of line ${i + 1}`} placeholder="Per unit" value={line.quoted_price} disabled={form.saving} onChange={(quoted_price) => update({ ...line, quoted_price })} />
                    <p className="text-right text-sm font-semibold text-ink-900 max-md:col-span-2">{line.quoted_price !== null ? inr(lineTotal(line)) : <span className="font-normal text-ink-500">No price</span>}</p>
                  </div>
                )}
              </RowsInput>
            )}
          </FormField>
          <ProductSearch label="Add a product from the catalogue" placeholder="Add a product from the catalogue" disabled={form.saving} onPick={(product) => setItems([...items, { product_id: product.id, description: product.name, qty: 1, quoted_price: product.price }])} />
          <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
            <FormField
              form={form}
              name="quoted_amount"
              label="Total of the quotation"
              required
              hint={!sum ? 'Adds up by itself when you enter prices above. You can also enter only a total.' : quoted_amount === sum ? 'Adds up from the lines. Change it for delivery charges or a special discount.' : `The lines add up to ${inr(sum)}.`}
              aside={
                quoted_amount !== sum && sum > 0 && (
                  <Button variant="ghost" size="sm" className="-my-2" onClick={() => form.set('quoted_amount', sum)}>
                    Use {inr(sum)}
                  </Button>
                )
              }
            >
              {(f) => <MoneyInput {...f} />}
            </FormField>
            <FormField form={form} name="quote_valid_until" label="Valid until" required>
              {(f) => <DateInput {...f} min={today()} />}
            </FormField>
          </div>
          <TextareaField form={form} name="quote_message" label="Message" hint="Delivery time, payment terms and what is included." placeholder={'Prices include GST and delivery to your campus.\nDelivery within 10 days after your confirmation.'} rows={4} max={5000} />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="submit" icon={<Send size={17} />} loading={form.saving}>
              Send quotation
            </Button>
            <p className="text-[13px] text-ink-500">Goes to {quote.email}. The customer can accept it in the store account.</p>
          </div>
        </div>
      </Form>
    </ChartCard>
  );
}

function Quotation({ quote }: { quote: AdminQuote }) {
  return (
    <ChartCard title="Quotation" description={quote.quote_valid_until ? `Valid until ${date(quote.quote_valid_until)}` : undefined}>
      <div className="grid gap-4">
        {quote.status === 'accepted' && (
          <Alert tone="success" title="The customer accepted">
            Arrange delivery and payment with {quote.contact_name}, then mark it as fulfilled.
          </Alert>
        )}
        {quote.items.length > 0 && (
          <ul className="divide-y divide-line text-sm">
            {quote.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-4 py-2.5 first:pt-0">
                <span className="min-w-0 text-ink-900">
                  {item.description}
                  <span className="block text-xs text-ink-500">
                    {number(item.qty)}
                    {item.quoted_price !== null ? ` × ${inr(item.quoted_price)}` : ' units'}
                  </span>
                </span>
                {item.quoted_price !== null && <span className="shrink-0 font-medium text-ink-900">{inr(lineTotal(item))}</span>}
              </li>
            ))}
          </ul>
        )}
        <p className="flex justify-between gap-4 border-t border-line pt-3 text-base font-bold text-ink-950">
          <span>Total</span> <span>{quote.quoted_amount !== null ? inr(quote.quoted_amount) : 'No quotation sent'}</span>
        </p>
        {quote.quote_message && <p className="rounded-xl bg-soft px-4 py-3 text-sm whitespace-pre-line text-ink-900">{quote.quote_message}</p>}
      </div>
    </ChartCard>
  );
}

function QuoteNote({ quote, onChange }: QuoteProps) {
  const { can } = useAdmin();
  const form = useAdminForm({
    initial: { admin_note: quote.admin_note ?? '' },
    save: (values) => adminApi.patch<AdminQuote>(`/bulk-quotes/${quote.id}`, values),
    savedMessage: 'Note saved',
    onSaved: onChange,
  });
  return (
    <ChartCard title="Internal note">
      {can('bulk_orders', 'edit') ? (
        <Form form={form} className="grid gap-3">
          <TextareaField form={form} name="admin_note" label={<span className="sr-only">Internal note</span>} placeholder="Principal prefers a call in the morning" rows={4} />
          {form.dirty && (
            <Button type="submit" size="sm" loading={form.saving} className="justify-self-end">
              Save note
            </Button>
          )}
        </Form>
      ) : (
        <p className="text-sm whitespace-pre-line">{quote.admin_note ?? 'No note.'}</p>
      )}
    </ChartCard>
  );
}
