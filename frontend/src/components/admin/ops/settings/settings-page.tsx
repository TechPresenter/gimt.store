'use client';

import { Store } from 'lucide-react';
import type { ReactNode } from 'react';
import { Form, FormField, FormSection, PhoneField, SaveBar, SelectField, TextareaField, TextField } from '@/components/admin/kit/form';
import { MoneyInput, NumberInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { AdminForm } from '@/lib/admin/use-admin-form';
import { INDIAN_STATES } from '@/lib/india';
import { publicPhone } from '@/lib/phone';
import type { AdminSettings } from '@/types/admin';
import { LookOnly } from '../../integrations/parts';
import { Anchor, useSettingsForm } from '../../integrations/service-card';

const STATES = [{ value: '', label: 'Choose a state' }, ...INDIAN_STATES.map((state) => ({ value: state, label: state }))];

interface TabProps<T extends object> {
  title: string;
  /** The settings of this tab. The others are left out, so that old values never undo the work of another tab. */
  pick: (settings: AdminSettings) => T;
  prepare?: (values: T) => T;
  children: (form: AdminForm<T>) => ReactNode;
}

function SettingsTab<T extends object>({ title, pick, ...rest }: TabProps<T>) {
  const settings = useAdminData<AdminSettings>('/settings');
  return (
    <>
      <PageHeader title={title} />
      <Loaded of={settings}>{(data) => <Fields initial={pick(data)} {...rest} />}</Loaded>
    </>
  );
}

function Fields<T extends object>({ initial, prepare, children }: Pick<TabProps<T>, 'prepare' | 'children'> & { initial: T }) {
  const canEdit = useAdmin().can('settings', 'edit');
  const form = useSettingsForm({ initial, prepare });
  return (
    <Form form={form}>
      <LookOnly className="mb-4" />
      {/* The margin keeps a focused field with an error clear of the save bar. */}
      <fieldset disabled={!canEdit} className="grid min-w-0 gap-4 [&_:is(input,select,textarea)]:scroll-my-28">
        {children(form)}
      </fieldset>
      {canEdit && <SaveBar form={form} />}
    </Form>
  );
}

const general = ({ store_name, tagline, legal_line, support_hours, support_phone, support_email, whatsapp, address, dispatch, social, apps }: AdminSettings) => ({ store_name, tagline, legal_line, support_hours, support_phone, support_email, whatsapp, address, dispatch, social, apps });

export const GeneralSettings = () => (
  <SettingsTab title="General settings" pick={general} prepare={(values) => ({ ...values, support_phone: publicPhone(values.support_phone) })}>
    {(form) => (
      <>
        <FormSection title="Store and contact" columns={2}>
          <TextField form={form} name="store_name" label="Store name" required maxLength={80} />
          <TextField form={form} name="tagline" label="Tagline" maxLength={120} />
          <TextField form={form} name="legal_line" label="Line below the logo" maxLength={160} />
          <TextField form={form} name="support_hours" label="Support hours" maxLength={80} />
          <FormField form={form} name="support_phone" label="Support phone" required hint="Landline and toll-free numbers work too.">
            {(f) => <PhoneInput autoComplete="off" maxLength={25} value={f.value} disabled={f.disabled} onChange={(e) => f.onChange(e.target.value)} />}
          </FormField>
          <TextField form={form} name="support_email" label="Support e-mail" type="email" required />
          <PhoneField form={form} name="whatsapp" label="WhatsApp number" autoComplete="off" hint="Mobile or landline, for the chat button in the store. Empty = no button." />
          <TextField form={form} name="address.line1" label="Address" maxLength={200} hint="Customers see it on the contact page and in e-mails." />
          <TextField form={form} name="address.city" label="City" maxLength={80} />
          <SelectField form={form} name="address.state" label="State" options={STATES} />
          <TextField form={form} name="address.pincode" label="Pincode" inputMode="numeric" maxLength={6} />
          <TextField form={form} name="address.country" label="Country" maxLength={60} />
        </FormSection>
        <Anchor id="dispatch">
          <FormSection title="Dispatch address" help="Couriers collect parcels here, and what cannot be delivered comes back here. It stands on packing slips and labels. Empty = the address above." columns={2}>
            <TextField form={form} name="dispatch.line1" label="Address" maxLength={120} />
            <TextField form={form} name="dispatch.line2" label="Address, second line" maxLength={120} />
            <TextField form={form} name="dispatch.city" label="City" maxLength={60} />
            <SelectField form={form} name="dispatch.state" label="State" options={STATES} />
            <TextField form={form} name="dispatch.pincode" label="Pincode" inputMode="numeric" maxLength={6} />
            <TextField form={form} name="dispatch.name" label="Contact person" maxLength={80} hint="Empty = the store name." />
            <PhoneField form={form} name="dispatch.phone" label="Phone for the courier" autoComplete="off" hint="Empty = the support phone." />
          </FormSection>
        </Anchor>
        <FormSection title="Social and app links" columns={2}>
          <TextField form={form} name="social.instagram" label="Instagram" type="url" placeholder="https://www.instagram.com/…" />
          <TextField form={form} name="social.facebook" label="Facebook" type="url" placeholder="https://www.facebook.com/…" />
          <TextField form={form} name="social.youtube" label="YouTube" type="url" placeholder="https://www.youtube.com/@…" />
          <TextField form={form} name="social.linkedin" label="LinkedIn" type="url" placeholder="https://www.linkedin.com/company/…" />
          <TextField form={form} name="social.x" label="X (Twitter)" type="url" placeholder="https://x.com/…" />
          <TextField form={form} name="apps.google_play" label="App on Google Play" type="url" placeholder="https://play.google.com/store/apps/…" />
          <TextField form={form} name="apps.app_store" label="App in the App Store" type="url" placeholder="https://apps.apple.com/in/app/…" />
        </FormSection>
      </>
    )}
  </SettingsTab>
);

const orders = ({ free_shipping_above, order_alert_email, unpaid_order_minutes, return_window_days, max_downloads, seller }: AdminSettings) => ({ free_shipping_above, order_alert_email, unpaid_order_minutes, return_window_days, max_downloads, seller });

export const OrderSettings = () => (
  <SettingsTab title="Orders and invoice" pick={orders}>
    {(form) => (
      <>
        <FormSection
          title="Orders"
          columns={2}
          action={
            <Button href="/admin/settings/payments" size="sm" variant="outline">
              Payment gateway
            </Button>
          }
        >
          <FormField form={form} name="free_shipping_above" label="Free delivery from" required hint="The limit of Standard Delivery. 0 = never free. The thin bar at the top of the shop always shows the present amount.">
            {(f) => <MoneyInput {...f} />}
          </FormField>
          <TextField form={form} name="order_alert_email" label="E-mail for new orders" type="email" hint="Gets a message for every order. Empty = nobody." />
          <div className="grid gap-4 border-t border-line pt-4 md:col-span-2 md:grid-cols-2">
            <FormField form={form} name="unpaid_order_minutes" label="Cancel unpaid online orders after" required hint="Until then the items stay reserved for the customer.">{(f) => <NumberInput {...f} unit="minutes" />}</FormField>
            <FormField form={form} name="return_window_days" label="Returns accepted for" required hint="Counted from the day of delivery.">{(f) => <NumberInput {...f} unit="days" />}</FormField>
            <FormField form={form} name="max_downloads" label="Downloads per e-book" required hint="How often a customer can download each file.">{(f) => <NumberInput {...f} />}</FormField>
          </div>
        </FormSection>
        <Anchor id="invoice">
          <FormSection title="Invoice details" help="With a GSTIN customers get a tax invoice, without one a bill of supply." columns={2}>
            <TextField form={form} name="seller.name" label="Legal name of the seller" required maxLength={160} />
            <FormField form={form} name="seller.gstin" label="GSTIN" hint="Empty = not registered for GST.">
              {(f) => <Input maxLength={15} placeholder="06ABCDE1234F1Z5" value={f.value} disabled={f.disabled} onChange={(e) => f.onChange(e.target.value.toUpperCase())} />}
            </FormField>
            <TextareaField form={form} name="seller.address" label="Registered address" rows={3} max={300} />
            <SelectField form={form} name="seller.state" label="State" options={STATES} hint="Decides between CGST with SGST (same state) and IGST (other states)." />
          </FormSection>
        </Anchor>
      </>
    )}
  </SettingsTab>
);
