'use client';

import { SlidersHorizontal } from 'lucide-react';
import { CardFooter, useIsSuperAdmin } from '@/components/admin/integrations/parts';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Form, FormField, SwitchField } from '@/components/admin/kit/form';
import { NumberInput, StringListInput } from '@/components/admin/kit/inputs';
import { Alert } from '@/components/ui/alert';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import type { AnalyticsSettings } from '@/types/analytics';

type Rules = Pick<AnalyticsSettings, 'is_on' | 'recognise_returning' | 'skip_staff' | 'skip_addresses' | 'keep_months'>;

const MOST_MONTHS = 60;
const V4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;

/** "203.0.113.7", "203.0.113.0/24" and the same for the long addresses of IPv6 */
function isAddress(text: string): boolean {
  const [address = '', bits, more] = text.split('/');
  const isShort = V4.test(address);
  const isLong = !isShort && address.includes(':') && URL.canParse(`http://[${address}]`);
  return (isShort || isLong) && more === undefined && (bits === undefined || (/^\d{1,3}$/.test(bits) && Number(bits) <= (isShort ? 32 : 128)));
}

function check({ skip_addresses, keep_months }: Rules): Record<string, string> {
  const wrong = skip_addresses.map((address) => address.trim()).find((address) => address && !isAddress(address));
  return {
    ...(wrong && { skip_addresses: `“${wrong}” is not an internet address. Write it like 203.0.113.7, or 203.0.113.0/24 for a whole network.` }),
    ...((!keep_months || keep_months > MOST_MONTHS) && { keep_months: `Choose a number from 1 to ${MOST_MONTHS}.` }),
  };
}

const rulesOf = ({ is_on, recognise_returning, skip_staff, skip_addresses, keep_months }: AnalyticsSettings): Rules => ({ is_on, recognise_returning, skip_staff, skip_addresses, keep_months });

export function RulesForm({ settings, onSaved }: { settings: AnalyticsSettings; onSaved: (settings: AnalyticsSettings) => void }) {
  const canEdit = useAdmin().can('analytics', 'edit');
  const isSuper = useIsSuperAdmin();
  const saved = rulesOf(settings);
  const form = useAdminForm({
    initial: saved,
    check,
    save: (values, before) => adminApi.put<AnalyticsSettings>('/analytics/settings', changes(before, { ...values, skip_addresses: values.skip_addresses.map((address) => address.trim()).filter(Boolean) })),
    onSaved: (result) => {
      onSaved(result);
      form.reset(rulesOf(result));
    },
    savedMessage: 'Saved. The next visits are counted this way.',
  });
  const { is_on, keep_months } = form.values;
  const isShorter = !!keep_months && keep_months < saved.keep_months;

  return (
    <ChartCard title="What is counted" icon={<SlidersHorizontal />}>
      {!canEdit && <Alert className="mb-4">You can look at these settings, but your role may not change them.</Alert>}
      <Form form={form} className="grid gap-5">
        <SwitchField form={form} name="is_on" label="Count the visits" hint="Counts visits, pages, clicks and orders on your own server. No other company gets the numbers. Switched off, nothing new is counted and the old numbers stay." disabled={!canEdit} />
        <SwitchField
          form={form}
          name="skip_staff"
          label="Leave out the team"
          hint="Whoever is signed in to this panel is not counted in the same browser. As long as the shop runs only on your own computer, your visits are counted all the same, so that there is something to see."
          disabled={!canEdit || !is_on}
        />
        <SwitchField
          form={form}
          name="recognise_returning"
          label="Recognise returning visitors"
          hint="Shows how many people come back after days or weeks. This needs their permission, so the shop asks new visitors with a small question. Whoever says no is still counted, but as a new visitor each day."
          disabled={!canEdit || !is_on}
        />
        <div className="grid gap-5 border-t border-line pt-5">
          <FormField
            form={form}
            name="skip_addresses"
            label="Internet addresses to leave out"
            hint={isSuper ? 'For example of your office or of the agency that works on the shop. Search for “my IP address” on that computer to find it. Many connections get a new address now and then, so “Leave out the team” is usually the better way.' : 'Only a Super Admin can change these addresses.'}
            disabled={!canEdit || !isSuper}
          >
            {(f) => (f.disabled && !f.value.length ? <p className="text-sm text-ink-600">None</p> : <StringListInput {...f} noun="address" placeholder="203.0.113.7" max={50} />)}
          </FormField>
          <FormField form={form} name="keep_months" label="Keep single visits for" hint="Afterwards single visits are deleted. The totals of each day stay, so you can still compare the years." disabled={!canEdit}>
            {(f) => <NumberInput {...f} unit="months" className="max-w-44" />}
          </FormField>
          {isShorter && <Alert tone="warning">Visits older than {keep_months} months are deleted within a day of saving. That cannot be undone; only their daily totals stay.</Alert>}
        </div>
        {canEdit && <CardFooter form={form} saveLabel="Save changes" />}
      </Form>
    </ChartCard>
  );
}
