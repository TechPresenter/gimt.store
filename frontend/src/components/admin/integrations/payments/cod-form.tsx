'use client';

import { Form, FormField, FormSection, SwitchField } from '@/components/admin/kit/form';
import { MoneyInput } from '@/components/admin/kit/inputs';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { AdminSettings, PaymentSettings } from '@/types/admin';
import { CardFooter } from '../parts';

/** Rules for cash on delivery. They are ordinary store settings, so everyone who may change those may change them. */
export function CodForm({ cod, onSaved }: { cod: PaymentSettings['cod']; onSaved: () => void }) {
  const canEdit = useAdmin().can('settings', 'edit');
  const form = useAdminForm<PaymentSettings['cod'], AdminSettings>({
    initial: cod,
    save: (values) => adminApi.put<AdminSettings>('/settings', values),
    savedMessage: 'Cash on delivery saved',
    onSaved,
  });
  return (
    <Form form={form}>
      <FormSection title="Cash on delivery">
        <fieldset disabled={!canEdit} className="grid min-w-0 gap-4">
          <SwitchField form={form} name="cod_enabled" label="Offer cash on delivery" hint="Areas without cash on delivery are set under Shipping & Delivery, Pincodes. E-books are always paid online." />
          {form.values.cod_enabled && (
            <div className="grid gap-4 md:grid-cols-3">
              <FormField form={form} name="cod_fee" label="Fee" required hint="Added to the order. 0 = no fee.">
                {(f) => <MoneyInput {...f} />}
              </FormField>
              <FormField form={form} name="cod_min_order" label="From order value" required hint="0 = every order.">
                {(f) => <MoneyInput {...f} />}
              </FormField>
              <FormField form={form} name="cod_max_order" label="Up to order value" required hint="Larger orders must be paid online.">
                {(f) => <MoneyInput {...f} />}
              </FormField>
            </div>
          )}
        </fieldset>
        {canEdit && <CardFooter form={form} />}
      </FormSection>
    </Form>
  );
}
