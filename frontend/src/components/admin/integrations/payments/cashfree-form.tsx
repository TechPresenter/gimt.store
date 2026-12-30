'use client';

import { Trash2 } from 'lucide-react';
import type { SyntheticEvent } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form, FormField, FormSection, SwitchField, TextField } from '@/components/admin/kit/form';
import { Button } from '@/components/ui/button';
import { Checkbox, RadioCards } from '@/components/ui/choice';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { PaymentMethod, PaymentSettings } from '@/types/admin';
import { CardFooter, CheckAnswer, CheckButton, keepHint, KeysNote, LastCheck, SecretInput, useCheck, useIsSuperAdmin } from '../parts';

type Values = PaymentSettings['settings'] & { secret_key: string; is_active: boolean };

const METHODS: [PaymentMethod, string, string][] = [
  ['upi', 'UPI', 'Google Pay, PhonePe, Paytm and every other UPI app'],
  ['cards', 'Cards', 'Credit, debit and prepaid cards'],
  ['netbanking', 'Net banking', 'Login at the customer’s bank'],
  ['wallets', 'Wallets', 'Paytm, Amazon Pay and others'],
  ['paylater', 'Pay later', 'Pay at the end of the month'],
  ['emi', 'EMI', 'Monthly instalments, with or without a card'],
];

interface CashfreeFormProps {
  payments: PaymentSettings;
  onSaved: (payments: PaymentSettings) => void;
}

/** Give it a new key after saving, so that it starts again from what the server has stored. */
export function CashfreeForm({ payments: { connection, settings }, onSaved }: CashfreeFormProps) {
  const isSuper = useIsSuperAdmin();
  const confirm = useConfirm();
  const check = useCheck();
  const form = useAdminForm<Values, PaymentSettings>({
    initial: { ...settings, secret_key: '', is_active: connection.is_saved ? connection.is_active : true },
    save: (values) => adminApi.put<PaymentSettings>('/settings/payments', values),
    savedMessage: 'Cashfree settings saved',
    onSaved,
  });
  const { values } = form;
  const keepsSecret = connection.has_secret_key && values.app_id === settings.app_id && values.mode === settings.mode;
  const wasLive = connection.source !== 'none' && settings.mode === 'production';
  const goesLive = values.is_active && values.mode === 'production' && !wasLive;
  const leavesLive = values.is_active && values.mode === 'sandbox' && wasLive;

  async function submit(event?: SyntheticEvent) {
    event?.preventDefault();
    if (goesLive && !(await confirm({ title: 'Take real payments?', text: 'From now on customers pay with real money, and Cashfree transfers it to your bank account. Please place one small order yourself afterwards and check that it arrives.', confirmLabel: 'Go live' }))) return;
    if (leavesLive && !(await confirm({ title: 'Stop taking real payments?', text: 'In test mode everyone can place orders, e-books included, without paying real money. To only stop online payment, stay in live mode and switch it off instead.', confirmLabel: 'Use test mode', danger: true }))) return;
    await form.submit();
  }

  const remove = () =>
    confirm({
      title: 'Remove the Cashfree keys?',
      text: 'Customers can no longer pay online, and earlier payments can no longer be checked or refunded from this panel. To only stop new payments, switch online payment off instead.',
      confirmLabel: 'Remove keys',
      danger: true,
      run: async () => onSaved(await adminApi.del<PaymentSettings>('/settings/payments')),
    });

  const toggle = (method: PaymentMethod, on: boolean) => form.set('methods', on ? [...values.methods, method] : values.methods.filter((other) => other !== method));

  return (
    <Form form={{ ...form, submit }}>
      <FormSection title="Cashfree account">
        {!isSuper && <KeysNote />}
        <fieldset disabled={!isSuper} className="grid min-w-0 gap-5">
          <RadioCards
            legend="Mode"
            value={values.mode}
            onChange={(mode) => {
              form.set('mode', mode);
              check.clear();
            }}
            className="sm:grid-cols-2"
            options={[
              { value: 'sandbox', title: 'Test mode', description: 'For trying out. No real money moves.', disabled: !isSuper },
              { value: 'production', title: 'Live mode', description: 'Customers pay with real money.', disabled: !isSuper },
            ]}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <TextField form={form} name="app_id" label="App ID" required maxLength={100} autoComplete="off" autoCapitalize="none" spellCheck={false} hint={`Use the ${values.mode === 'production' ? 'live' : 'test'} keys. Each mode has its own.`} />
            <FormField form={form} name="secret_key" label="Secret key" required={!keepsSecret} hint={keepsSecret ? keepHint(isSuper) : connection.has_secret_key ? 'Enter the secret key that belongs to this App ID and mode. The keys used so far stay stored for payments already made with them.' : 'It is stored encrypted and never shown again.'}>
              {(f) => <SecretInput {...f} stored={keepsSecret} ending={connection.secret_key_ending} />}
            </FormField>
          </div>
          <fieldset aria-describedby="methods-hint">
            <legend className="text-[13px] font-semibold text-ink-900">Ways to pay</legend>
            <p id="methods-hint" className="mt-0.5 mb-2 text-[13px] text-ink-500">Customers see the ticked ones, as far as Cashfree has approved them for your account.</p>
            <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2 [&_label]:items-start">
              {METHODS.map(([method, name, note]) => (
                <Checkbox
                  key={method}
                  checked={values.methods.includes(method)}
                  disabled={!isSuper || form.saving}
                  onChange={(e) => toggle(method, e.target.checked)}
                  label={
                    <>
                      <span className="font-medium text-ink-900">{name}</span>
                      <span className="block text-[13px] text-ink-500">{note}</span>
                    </>
                  }
                />
              ))}
            </div>
            {form.errors.methods && (
              <p role="alert" className="mt-1.5 text-[13px] font-medium text-rose">
                {form.errors.methods}
              </p>
            )}
          </fieldset>
          <SwitchField form={form} name="is_active" label="Customers can pay online" hint="Off = only cash on delivery. Refunds of earlier payments still work." />
        </fieldset>
        {isSuper && (
          <>
            {check.result ? <CheckAnswer result={check.result} /> : <LastCheck check={connection.check} />}
            <CardFooter form={form} always={!connection.is_saved}>
              <CheckButton busy={check.busy} disabled={form.saving} onClick={() => void check.run('/settings/payments/check', { app_id: values.app_id, secret_key: values.secret_key, mode: values.mode })}>
                Check keys
              </CheckButton>
              {connection.is_saved && (
                <Button variant="ghost" icon={<Trash2 size={16} />} disabled={form.saving} onClick={() => void remove()}>
                  Remove
                </Button>
              )}
            </CardFooter>
          </>
        )}
      </FormSection>
    </Form>
  );
}
