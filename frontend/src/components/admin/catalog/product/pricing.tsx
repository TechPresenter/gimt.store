'use client';

import type { ReactNode } from 'react';
import { FormField, TextField } from '@/components/admin/kit/form';
import { MoneyInput } from '@/components/admin/kit/inputs';
import { Select } from '@/components/ui/input';
import type { AdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import { inr, percent } from '@/lib/format';
import type { ProductValues } from './values';

const GST_RATES = [0, 5, 18, 40];
const HSN = [
  ['4901', 'Printed books'], ['4903', 'Picture and colouring books for children'], ['4820', 'Notebooks, registers, diaries'], ['4802', 'Writing and printing paper'],
  ['9608', 'Pens, markers'], ['9609', 'Pencils, crayons'], ['3213', 'Artists’ colours'], ['9017', 'Geometry and drawing instruments'], ['4202', 'School bags, pouches'],
  ['8470', 'Calculators'], ['9503', 'Toys, puzzles, kits'], ['9023', 'Models for teaching'], ['998431', 'E-books and online text'], ['999293', 'Courses and coaching'],
] as const;

const round = (value: number) => Math.round(value * 100) / 100;

export function Pricing({ form }: { form: AdminForm<ProductValues> }) {
  const { mrp, price, cost_price, gst_rate } = form.values;
  const rates = GST_RATES.includes(gst_rate) ? GST_RATES : [...GST_RATES, gst_rate].sort((a, b) => a - b);
  const tax = price ? round((price * gst_rate) / (100 + gst_rate)) : 0;
  const net = round((price ?? 0) - tax);
  const profit = cost_price === null ? null : round(net - cost_price);
  const off = mrp && price && mrp > price ? Math.round((1 - price / mrp) * 100) : 0;

  return (
    <>
      <FormField form={form} name="mrp" label="MRP" required hint="Printed price, including GST.">
        {(f) => <MoneyInput {...f} />}
      </FormField>
      <FormField form={form} name="price" label="Selling price" required hint="What customers pay, including GST.">
        {(f) => <MoneyInput {...f} />}
      </FormField>
      <FormField form={form} name="cost_price" label="Cost price" hint="What one piece costs you, without GST. Customers never see it.">
        {(f) => <MoneyInput {...f} />}
      </FormField>
      <FormField form={form} name="gst_rate" label="GST rate" hint="Ask your accountant when you are not sure.">
        {(f) => <Select value={String(f.value)} disabled={f.disabled} onChange={(e) => f.onChange(Number(e.target.value))} options={rates.map((rate) => ({ value: String(rate), label: rate ? `${rate}%` : 'Exempt (0%)' }))} />}
      </FormField>
      <div>
        <TextField form={form} name="hsn_code" label="HSN or SAC code" list="hsn-codes" inputMode="numeric" maxLength={10} hint="4, 6 or 8 digits, printed on invoices." />
        <datalist id="hsn-codes">
          {HSN.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </datalist>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 self-start rounded-xl bg-brand-50/60 p-4 text-sm md:col-span-2 xl:grid-cols-4" aria-label="Price breakdown">
        <Fact label="Discount">{off > 0 && mrp && price ? <span className="text-mint-ink">{off}% off, saves {inr(round(mrp - price))}</span> : 'None'}</Fact>
        <Fact label={`GST in the price${gst_rate ? ` (${gst_rate}%)` : ''}`}>
          {price ? inr(tax) : '–'}
          {tax > 0 && <Note>CGST {inr(round(tax / 2))} + SGST {inr(round(tax - round(tax / 2)))}, or IGST {inr(tax)}</Note>}
        </Fact>
        <Fact label="You receive">
          {price ? inr(net) : '–'}
          {tax > 0 && <Note>without GST</Note>}
        </Fact>
        <Fact label="Margin">
          {profit === null || !price ? (
            <Note>Enter the cost price to see it</Note>
          ) : (
            <span className={cn(profit < 0 ? 'text-rose' : 'text-mint-ink')}>
              {inr(profit)} ({percent((profit / net) * 100, 1)})
            </span>
          )}
        </Fact>
      </dl>
    </>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-xs text-ink-500">{label}</dt>
    <dd className="mt-0.5 font-semibold text-ink-900">{children}</dd>
  </div>
);
const Note = ({ children }: { children: ReactNode }) => <span className="block text-xs font-normal text-ink-500">{children}</span>;
