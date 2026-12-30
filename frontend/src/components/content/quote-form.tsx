'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { BulkQuoteInput, QuoteKind } from '@/types/api';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { api } from '@/lib/api-client';
import { INDIAN_STATES } from '@/lib/india';
import { normalizePhone } from '@/lib/phone';
import { isEmail, isPhone, isRequired, normalizeAmount, optionalGstin, optionalPincode } from '@/lib/validation';
import { FormSuccess, HoneyPot } from './form-parts';
import { ProductLookup } from './product-lookup';
import { QUOTE_KINDS } from './quote-kinds';
import { useForm } from './use-form';

const INSTITUTIONS = ['School', 'College', 'Coaching', 'Library', 'NGO', 'Corporate', 'Other'];
const MAX_ITEMS = 50;

interface Row {
  key: number;
  description: string;
  product_id: number | null;
  qty: string;
}

const isFilled = (row: Row) => row.description.trim() !== '' || row.qty !== '';

/** @param hasGst the seller is registered for GST and can write GST invoices */
export function QuoteForm({ initialKind, today, offersWhatsApp, hasGst }: { initialKind: QuoteKind; today: string; offersWhatsApp: boolean; hasGst: boolean }) {
  const [wantsWhatsApp, setWantsWhatsApp] = useState(false);
  const [rows, setRows] = useState<Row[]>([{ key: 0, description: '', product_id: null, qty: '' }]);
  const items = rows.filter(isFilled);
  const form = useForm({
    initial: {
      kind: initialKind as string, institution_name: '', institution_type: '', contact_name: '', designation: '', email: '', phone: '', city: '', state: '', pincode: '',
      gstin: '', requirement: '', budget: '', needed_by: '',
    },
    checks: {
      institution_name: isRequired('the name of your institution'),
      institution_type: (value) => (value ? null : 'Choose the type of institution.'),
      contact_name: isRequired('your name'),
      email: isEmail,
      phone: isPhone,
      city: isRequired('your city'),
      state: (value) => (value ? null : 'Choose your state.'),
      pincode: optionalPincode,
      gstin: optionalGstin,
      requirement: (value) => (value.trim().length >= 5 ? null : 'Tell us what you need.'),
      budget: (value) => (/^(\d+(\.\d{1,2})?)?$/.test(normalizeAmount(value)) ? null : 'Enter the amount in figures, for example 50,000.'),
      needed_by: (value) => (!value || value >= today ? null : 'Choose today or a later date.'),
    },
    extraChecks: () =>
      Object.fromEntries(
        items.flatMap((row, i) => {
          const qty = Number(row.qty);
          return [
            ...(row.description.trim() ? [] : [[`items.${i}.description`, 'Enter a product.']]),
            ...(Number.isInteger(qty) && qty > 0 ? [] : [[`items.${i}.qty`, 'Enter a number.']]),
          ];
        }),
      ) as Record<string, string>,
    send: (v, website) => {
      const input: BulkQuoteInput = {
        kind: v.kind as QuoteKind,
        institution_name: v.institution_name,
        institution_type: v.institution_type,
        contact_name: v.contact_name,
        designation: v.designation.trim() || undefined,
        email: v.email,
        phone: normalizePhone(v.phone),
        city: v.city,
        state: v.state,
        pincode: v.pincode.trim() || undefined,
        gstin: v.gstin.replace(/\s/g, '').toUpperCase() || undefined,
        requirement: v.requirement,
        estimated_qty: items.reduce((sum, row) => sum + Number(row.qty), 0) || undefined,
        budget: Number(normalizeAmount(v.budget)) || undefined,
        needed_by: v.needed_by || undefined,
        ...(offersWhatsApp && { whatsapp_opt_in: wantsWhatsApp }),
        items: items.map((row) => ({ product_id: row.product_id ?? undefined, description: row.description.trim(), qty: Number(row.qty) })),
      };
      return api.post<{ quote_number: string; message: string }>('/bulk-quotes', { ...input, website });
    },
    lead: (values) => values.kind,
  });
  const { errors, field } = form;

  const change = (key: number, patch: Partial<Row>) => setRows((all) => all.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const addRow = () => setRows((all) => [...all, { key: (all.at(-1)?.key ?? 0) + 1, description: '', product_id: null, qty: '' }]);

  if (form.result) {
    return (
      <FormSuccess title="Quote request received">
        <p>{form.result.message}</p>
        <p>
          Your quote number is <strong className="text-lg text-ink-950">{form.result.quote_number}</strong>. Please keep it for any questions.
        </p>
        <Button href="/shop">Browse products</Button>
      </FormSuccess>
    );
  }
  return (
    <form ref={form.ref} data-clarity-mask="true" method="post" onSubmit={form.onSubmit} noValidate className="relative space-y-7 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-7">
      <fieldset className="min-w-0">
        <legend className="text-lg font-bold text-ink-950">Your institution</legend>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="What do you need?" error={errors.kind} required className="sm:col-span-2">
            <Select {...field('kind')} options={QUOTE_KINDS.map(({ kind, title }) => ({ value: kind, label: title }))} />
          </Field>
          <Field label="Name of institution" error={errors.institution_name} required>
            <Input {...field('institution_name')} autoComplete="organization" maxLength={190} />
          </Field>
          <Field label="Type of institution" error={errors.institution_type} required>
            <Select {...field('institution_type')} options={INSTITUTIONS} placeholder="Choose a type" />
          </Field>
          <Field label="City" error={errors.city} required>
            <Input {...field('city')} autoComplete="address-level2" maxLength={80} />
          </Field>
          <Field label="State" error={errors.state} required>
            <Select {...field('state')} autoComplete="address-level1" options={INDIAN_STATES} placeholder="Choose a state" />
          </Field>
          <Field label="PIN code" error={errors.pincode}>
            <Input {...field('pincode')} inputMode="numeric" autoComplete="postal-code" maxLength={6} />
          </Field>
          <Field label="GSTIN" error={errors.gstin} hint={hasGst ? 'For an invoice with GST credit' : undefined}>
            <Input {...field('gstin')} maxLength={15} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="text-lg font-bold text-ink-950">Products</legend>
        <p className="mt-1">Start typing to pick from the store, or describe any other item. You can also leave this empty and write below.</p>
        <ul className="mt-3 space-y-3">
          {rows.map((row, i) => {
            const at = items.indexOf(row);
            const errorOf = (part: string) => (at < 0 ? undefined : errors[`items.${at}.${part}`]);
            return (
              <li key={row.key} className="grid grid-cols-[minmax(0,1fr)_88px_40px] items-start gap-2.5">
                <Field label={`Item ${i + 1}`} error={errorOf('description')} hideLabel={i > 0}>
                  <ProductLookup
                    name={`item-${row.key}`}
                    value={row.description}
                    placeholder="Product or description"
                    onChange={(description, product_id) => {
                      change(row.key, { description, product_id });
                      form.clearError(`items.${at}.description`);
                    }}
                  />
                </Field>
                <Field label="Quantity" error={errorOf('qty')} hideLabel={i > 0}>
                  <Input
                    name={`qty-${row.key}`}
                    inputMode="numeric"
                    value={row.qty}
                    maxLength={7}
                    onChange={(e) => {
                      change(row.key, { qty: e.target.value.replace(/\D/g, '') });
                      form.clearError(`items.${at}.qty`);
                    }}
                  />
                </Field>
                <IconButton
                  label={`Remove item ${i + 1}`}
                  icon={<Trash2 size={18} />}
                  variant="danger"
                  disabled={rows.length === 1 && !isFilled(row)}
                  onClick={() => (rows.length === 1 ? change(row.key, { description: '', product_id: null, qty: '' }) : setRows(rows.filter((r) => r.key !== row.key)))}
                  className={i === 0 ? 'mt-[25px]' : ''}
                />
              </li>
            );
          })}
        </ul>
        {rows.length < MAX_ITEMS && (
          <Button variant="outline" size="sm" onClick={addRow} icon={<Plus size={16} aria-hidden />} className="mt-3 min-h-10">
            Add another item
          </Button>
        )}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label="Your requirement" error={errors.requirement} hint="Classes, subjects, editions, printing or packing wishes" required className="sm:col-span-2">
            <Textarea {...field('requirement')} rows={5} maxLength={5000} />
          </Field>
          <Field label="Budget (₹)" error={errors.budget}>
            <Input {...field('budget')} inputMode="numeric" maxLength={18} />
          </Field>
          <Field label="Needed by" error={errors.needed_by}>
            <Input {...field('needed_by')} type="date" min={today} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="text-lg font-bold text-ink-950">Who should we contact?</legend>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Your name" error={errors.contact_name} required>
            <Input {...field('contact_name')} autoComplete="name" maxLength={120} />
          </Field>
          <Field label="Designation" error={errors.designation}>
            <Input {...field('designation')} autoComplete="organization-title" placeholder="Principal, Librarian, Purchase officer" maxLength={80} />
          </Field>
          <Field label="E-mail" error={errors.email} required>
            <Input {...field('email')} type="email" autoComplete="email" />
          </Field>
          <Field label="Mobile number" error={errors.phone} required>
            <PhoneInput {...field('phone')} />
          </Field>
        </div>
        {offersWhatsApp && <Checkbox className="mt-3" label="Tell me on WhatsApp when my quotation is ready" checked={wantsWhatsApp} onChange={(e) => setWantsWhatsApp(e.target.checked)} />}
      </fieldset>

      <HoneyPot />
      {form.failure && <Alert tone="error">{form.failure}</Alert>}
      <Button type="submit" size="lg" disabled={!form.ready} loading={form.pending} className="max-sm:w-full">
        Request a quote
      </Button>
    </form>
  );
}
