'use client';

import { Braces, Building2, ClipboardList, Eye, Store, Truck } from 'lucide-react';
import { Form, FormField, FormLayout, FormSection, SaveBar, SelectField, SwitchField, TextField } from '@/components/admin/kit/form';
import { ImagePicker } from '@/components/admin/kit/image-picker';
import { DateInput, NumberInput, RowsInput, StringListInput } from '@/components/admin/kit/inputs';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { CopyButton } from '@/components/ui/copy-button';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import type { SeoOpeningHours, SeoStructured } from '@/types/seo';
import { Outside } from '../../integrations/parts';
import { Findings, shown, useCanEditSeo } from '../shared';
import { usePreview } from './use-preview';

const METHODS = [
  { value: 'ByMail', label: 'By courier or post' },
  { value: 'InStore', label: 'In the shop' },
  { value: 'AtKiosk', label: 'At a collection point' },
];
const FEES = [
  { value: '', label: 'Not stated' },
  { value: 'FreeReturn', label: 'Free for the customer' },
  { value: 'ReturnFeesCustomerResponsibility', label: 'The customer pays the parcel' },
];

export function StructuredForm({ structured }: { structured: SeoStructured }) {
  const canEdit = useCanEditSeo();
  const form = useAdminForm({
    initial: structured.settings,
    save: (values) => shown(adminApi.put<SeoStructured>('/seo/structured', values)),
    savedMessage: 'Structured data saved',
  });
  const { values } = form;
  const { data, error } = usePreview<SeoStructured>('/seo/structured/preview', values, structured);
  const noHours: SeoOpeningHours = { days: structured.days.slice(0, 6), opens: '10:00', closes: '19:00' };

  return (
    <Form form={form}>
      <FormLayout aside={<Preview nodes={data?.nodes ?? []} error={error} />}>
        <fieldset disabled={!canEdit} className="grid min-w-0 gap-4">
          <FormSection title="Your organisation" icon={Building2} help="Name, address, phone and social links come from Settings, General." columns={2}>
            <TextField form={form} name="organization.legal_name" label="Registered company name" maxLength={150} hint="As on your GST certificate, if it is not the shop name." />
            <TextField form={form} name="organization.alternate_name" label="Other name" maxLength={100} placeholder="GIMT" hint="A short form that people also use." />
            <FormField form={form} name="organization.founding_date" label="Founded on">
              {(f) => <DateInput {...f} />}
            </FormField>
            <SwitchField form={form} name="organization.show_gstin" label="State the GSTIN" hint="It is public anyway and makes the company easier to verify." className="md:pt-7" />
            <FormField form={form} name="organization.logo" label="Logo for Google" hint="Square, at least 112 × 112 px. Empty = the logo of the shop.">
              {(f) => <ImagePicker {...f} folder="misc" className="max-w-32" />}
            </FormField>
            <FormField form={form} name="organization.links" label="Other profiles of the shop" hint="Such as Google Maps, Wikipedia or a marketplace. Social links from the settings are included.">
              {(f) => <StringListInput {...f} noun="link" placeholder="https://" max={15} />}
            </FormField>
          </FormSection>

          <FormSection title="Delivery and returns" icon={Truck} help="Google can show both next to your products. The prices are those of your delivery methods, the return period is the one under Settings, Orders & invoice." columns={2}>
            <SwitchField form={form} name="shipping.is_active" label="State delivery charges and times" className="md:col-span-2" />
            {values.shipping.is_active && (
              <>
                <FormField form={form} name="shipping.handling_min" label="Packing takes at least" required>
                  {(f) => <NumberInput {...f} unit="days" />}
                </FormField>
                <FormField form={form} name="shipping.handling_max" label="Packing takes at most" required>
                  {(f) => <NumberInput {...f} unit="days" />}
                </FormField>
              </>
            )}
            <SwitchField form={form} name="returns.is_active" label="State the return policy" className="md:col-span-2" />
            {values.returns.is_active && (
              <>
                <SelectField form={form} name="returns.method" label="How items come back" options={METHODS} />
                <SelectField form={form} name="returns.fees" label="Who pays the way back" options={FEES} hint="It must match your returns policy page." />
              </>
            )}
          </FormSection>

          <FormSection title="Physical shop" icon={Store} help="Only if customers can visit you. It helps with searches such as “book shop near me”.">
            <SwitchField form={form} name="local.is_active" label="We have a shop that customers can visit" hint="The address is taken from Settings, General." />
            {values.local.is_active && (
              <div className="grid gap-4 md:grid-cols-2">
                <SelectField form={form} name="local.type" label="Kind of shop" options={structured.local_types} />
                <TextField form={form} name="local.name" label="Name on the sign" maxLength={100} hint="Empty = the name of the online shop." />
                <FormField form={form} name="local.latitude" label="Latitude" hint="Right-click the shop in Google Maps to copy both numbers.">
                  {(f) => <NumberInput {...f} decimals={7} negative placeholder="25.5941" />}
                </FormField>
                <FormField form={form} name="local.longitude" label="Longitude">
                  {(f) => <NumberInput {...f} decimals={7} negative placeholder="85.1376" />}
                </FormField>
                <TextField form={form} name="local.price_range" label="Price range" maxLength={20} placeholder="₹₹" />
                <FormField form={form} name="local.hours" label="Opening hours" className="md:col-span-2">
                  {(f) => (
                    <RowsInput value={f.value} onChange={f.onChange} disabled={f.disabled} blank={noHours} noun="time" max={14}>
                      {(row, update, i) => <Hours row={row} update={update} days={structured.days} number={i + 1} disabled={f.disabled} />}
                    </RowsInput>
                  )}
                </FormField>
              </div>
            )}
          </FormSection>

          <FormSection title="Details" icon={ClipboardList} columns={2}>
            <TextField form={form} name="default_brand" label="Brand of products without one" maxLength={80} hint="Leave it empty unless all of them really are your own brand." />
            <SwitchField form={form} name="search_box" label="Describe the search of the shop" hint="Google no longer shows a search box for this. Other search engines may still use it." className="md:pt-7" />
          </FormSection>
        </fieldset>
      </FormLayout>
      {canEdit && <SaveBar form={form} />}
    </Form>
  );
}

function Hours({ row, update, days, number, disabled }: { row: SeoOpeningHours; update: (row: SeoOpeningHours) => void; days: string[]; number: number; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line p-2.5">
      <div role="group" aria-label={`Days of time ${number}`} className="flex flex-wrap gap-1">
        {days.map((day) => {
          const on = row.days.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              aria-label={day}
              disabled={disabled}
              onClick={() => update({ ...row, days: on ? row.days.filter((other) => other !== day) : days.filter((other) => other === day || row.days.includes(other)) })}
              className={cn('h-9 min-w-10 rounded-lg border px-1.5 text-[13px] font-semibold', on ? 'border-brand-600 bg-brand-600 text-on-brand' : 'border-line bg-surface text-ink-600 hover:border-brand-300')}
            >
              {day.slice(0, 3)}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-2">
        <Input type="time" id={`hours-${number}-from`} aria-label={`Opens, time ${number}`} value={row.opens} disabled={disabled} onChange={(e) => update({ ...row, opens: e.target.value })} className="w-32" />
        <span aria-hidden>to</span>
        <Input type="time" id={`hours-${number}-to`} aria-label={`Closes, time ${number}`} value={row.closes} disabled={disabled} onChange={(e) => update({ ...row, closes: e.target.value })} className="w-32" />
      </div>
    </div>
  );
}

/** What stands on the homepage, with the result of the check. Follows the form before it is saved. */
const Preview = ({ nodes, error }: { nodes: SeoStructured['nodes']; error: string | null }) => (
  <FormSection title="Check and preview" icon={Eye} description="Follows your changes before they are saved">
    <div aria-live="polite">{error && <Alert tone="error">{error}</Alert>}</div>
    {nodes.map(({ name, json, findings }) => {
      const text = JSON.stringify(json, null, 2);
      return (
        <div key={name} className="grid gap-2.5 rounded-xl border border-line p-3">
          <div className="flex items-center gap-2">
            <Braces size={17} aria-hidden className="text-brand-600" />
            <h3 className="min-w-0 flex-1 text-sm">{name}</h3>
            {findings.some((finding) => finding.level === 'missing') ? <TonePill tone="rose">Incomplete</TonePill> : <TonePill tone="mint">Valid</TonePill>}
          </div>
          <Findings findings={findings} good="Everything Google asks for is there." />
          <details className="text-[13px]">
            <summary className="cursor-pointer font-semibold text-brand-700">Show the code</summary>
            <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-soft p-2.5 text-xs leading-5 whitespace-pre-wrap wrap-anywhere text-ink-900">{text}</pre>
            <CopyButton text={text} label="Copy" />
          </details>
        </div>
      );
    })}
    <p className="text-[13px]">
      When the shop is online, test a page with Google’s <Outside href="https://search.google.com/test/rich-results">Rich Results Test</Outside>.
    </p>
  </FormSection>
);
