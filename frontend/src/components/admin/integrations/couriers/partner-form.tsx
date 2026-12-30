'use client';

import { Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form, FormField, FormSection, SwitchField, TextField } from '@/components/admin/kit/form';
import { Hint } from '@/components/admin/kit/hint';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { RadioCards } from '@/components/ui/choice';
import { Input, Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { plural } from '@/lib/format';
import type { CourierCheck, CourierPartner, CourierPartnerName } from '@/types/admin';
import { CardFooter, CheckAnswer, CheckButton, keepHint, KeysNote, LastCheck, SecretInput, useIsSuperAdmin, type useCheck } from '../parts';
import { courierState, factsOf } from './state';

interface Values {
  email: string;
  secret: string;
  pickup_id: string;
  mode: 'test' | 'live';
  is_active: boolean;
}

/** What the keys are called at each company, and what to enter when the stored one no longer fits. */
const WORDS: Record<CourierPartnerName, { email: string; secret: string; other: string; pickup: string }> = {
  shiprocket: { email: 'Of the API user, not of your own login.', secret: 'Password of the API user', other: 'Enter the password of this API user.', pickup: 'Pickup address' },
  shipway: { email: 'Of your Shipway account.', secret: 'License key', other: 'Enter the license key of this account.', pickup: 'Warehouse' },
  shadowfax: { email: '', secret: 'Token', other: 'Each mode has a token of its own.', pickup: '' },
};

interface PartnerFormProps {
  partner: CourierPartner;
  check: ReturnType<typeof useCheck<CourierCheck>>;
  reload: () => void;
  onSaved: (partner: CourierPartner) => void;
}

/** Give it a new key after saving, so that it starts again from what the server has stored. */
export function PartnerForm({ partner, check, reload, onSaved }: PartnerFormProps) {
  const { name, label, connection, settings, open_bookings } = partner;
  const isSuper = useIsSuperAdmin();
  const confirm = useConfirm();
  // Shadowfax gets the dispatch address with every parcel and has a test system; the others keep a list of pickup addresses.
  const isShadowfax = name === 'shadowfax';
  const path = `/shipping/partners/${name}`;
  const words = WORDS[name];
  const bodyOf = ({ email, secret, pickup_id, mode, is_active }: Values) => ({ secret, is_active, ...(isShadowfax ? { mode } : { email, pickup_id }) });
  const runCheck = (values: Values) => void check.run(`${path}/check`, bodyOf(values)).then(reload);

  const form = useAdminForm<Values, CourierPartner>({
    initial: { email: settings.email, secret: '', pickup_id: settings.pickup_id, mode: settings.mode, is_active: connection.is_saved ? connection.is_active : true },
    save: (values) => adminApi.put<CourierPartner>(path, bodyOf(values)),
    savedMessage: `${label} saved`,
    onSaved: (next) => {
      onSaved(next);
      runCheck({ ...next.settings, secret: '', is_active: next.connection.is_active });
    },
  });
  const { values } = form;
  const keepsSecret = connection.has_secret && (isShadowfax ? values.mode === settings.mode : values.email.trim() === settings.email);
  const [state, meaning] = courierState(name, factsOf(partner));

  const found = check.result?.ok ? check.result.pickups : undefined;
  const pickups = (found ?? []).map((pickup) => ({ value: pickup.id, label: `${pickup.name}: ${pickup.address}${pickup.address.includes(pickup.pincode) ? '' : ` ${pickup.pincode}`}` }));
  // Before a check only the saved one is known.
  if (values.pickup_id && !pickups.some(({ value }) => value === values.pickup_id)) pickups.push({ value: settings.pickup_id, label: `${settings.pickup_name}, ${settings.pickup_pincode}` });

  /** The pickup addresses belong to the account. */
  function setEmail(email: string) {
    form.patch({ email, pickup_id: email.trim() === settings.email ? settings.pickup_id : '' });
    check.clear();
  }

  const remove = () =>
    confirm({
      title: `Remove ${label}?`,
      text: 'The keys are deleted here and no more parcels are booked. Finished parcels stay in the list.',
      confirmLabel: 'Remove keys',
      danger: true,
      run: async () => {
        await adminApi.del(path);
        check.clear();
        reload();
      },
    });

  return (
    <Form form={form}>
      <FormSection title={`${label} account`} description={connection.is_saved && meaning} action={<TonePill tone={state.tone}>{state.label}</TonePill>}>
        {!isSuper && <KeysNote />}
        <fieldset disabled={!isSuper} className="grid min-w-0 gap-4">
          {isShadowfax && (
            <RadioCards
              legend="Mode"
              value={values.mode}
              onChange={(mode) => {
                form.set('mode', mode);
                check.clear();
              }}
              className="sm:grid-cols-2"
              options={[
                { value: 'test', title: 'Test mode', description: 'For trying out. Nobody collects the parcels.', disabled: !isSuper },
                { value: 'live', title: 'Live mode', description: 'Real parcels that cost money.', disabled: !isSuper },
              ]}
            />
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {!isShadowfax && (
              <FormField form={form} name="email" label="E-mail" required hint={words.email}>
                {(f) => <Input type="email" maxLength={190} autoComplete="off" autoCapitalize="none" spellCheck={false} value={f.value} disabled={f.disabled} onChange={(e) => setEmail(e.target.value)} />}
              </FormField>
            )}
            <FormField form={form} name="secret" label={words.secret} required={!keepsSecret} hint={keepsSecret ? keepHint(isSuper) : connection.has_secret || isShadowfax ? words.other : 'It is stored encrypted and never shown again.'}>
              {(f) => <SecretInput {...f} stored={keepsSecret} ending={connection.secret_ending} />}
            </FormField>
            {!isShadowfax && (
              <FormField form={form} name="pickup_id" label={words.pickup} required className="md:col-span-2" hint={found && !found.length ? `There is none in your ${label} account yet. Add one there and check again.` : undefined}>
                {(f) => <Select value={f.value} disabled={f.disabled || !pickups.length} placeholder={pickups.length ? 'Choose one' : 'Check the connection first'} options={pickups} onChange={(e) => f.onChange(e.target.value)} />}
              </FormField>
            )}
          </div>
          <SwitchField form={form} name="is_active" label={`Book parcels with ${label}`} hint="Off = no new bookings. Parcels on their way are still followed." />
        </fieldset>
        {isSuper && (
          <>
            {check.result ? <CheckAnswer result={check.result} /> : <LastCheck check={connection.check} />}
            <CardFooter form={form} always={!connection.is_saved}>
              <CheckButton busy={check.busy} disabled={form.saving} onClick={() => runCheck(values)}>
                Check connection
              </CheckButton>
              {connection.is_saved && (
                <span className="flex items-center">
                  <Button variant="ghost" icon={<Trash2 size={16} />} disabled={form.saving || open_bookings > 0} onClick={() => void remove()}>
                    Remove
                  </Button>
                  {open_bookings > 0 && <Hint label="Open parcels" text={`${plural(open_bookings, 'parcel')} not finished yet. The keys can be removed after that. To stop new bookings, switch ${label} off.`} />}
                </span>
              )}
            </CardFooter>
          </>
        )}
      </FormSection>
    </Form>
  );
}
