'use client';

import { BellRing } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Form, FormField, SelectField } from '@/components/admin/kit/form';
import { TagsInput } from '@/components/admin/kit/inputs';
import { ErrorState } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { SecurityAlerts } from '@/types/security';

const PATH = '/security/alerts';
const FROM: { value: SecurityAlerts['from']; label: string }[] = [
  { value: 'low', label: 'Every incident' },
  { value: 'medium', label: 'Medium and high' },
  { value: 'high', label: 'Only high' },
  { value: 'never', label: 'Never' },
];

export function AlertsCard() {
  const alerts = useAdminData<SecurityAlerts>(PATH);
  return (
    <ChartCard title="Alerts" icon={<BellRing />} help="The bell of all Super Admins rings and an e-mail is sent, at most once an hour for the same incident.">
      {alerts.data ? <AlertsForm alerts={alerts.data} onSaved={alerts.setData} /> : alerts.error ? <ErrorState compact message={alerts.error.message} onRetry={alerts.reload} /> : <Skeleton className="h-20 rounded-xl" />}
    </ChartCard>
  );
}

const valuesOf = ({ from, emails }: SecurityAlerts) => ({ from, emails });

function AlertsForm({ alerts, onSaved }: { alerts: SecurityAlerts; onSaved: (alerts: SecurityAlerts) => void }) {
  const { can } = useAdmin();
  const canEdit = can('staff', 'edit');
  const form = useAdminForm<Omit<SecurityAlerts, 'mail_ready'>, SecurityAlerts>({
    initial: valuesOf(alerts),
    save: (values) => adminApi.put<SecurityAlerts>(PATH, values),
    savedMessage: 'Alerts saved',
    onSaved: (answer) => {
      onSaved(answer);
      form.reset(valuesOf(answer));
    },
  });
  const isOff = form.values.from === 'never';
  return (
    <Form form={form}>
      {!alerts.mail_ready && !isOff && (
        <Alert
          tone="warning"
          className="mb-4 max-sm:flex-wrap"
          action={
            can('settings') && (
              <Button size="sm" variant="outline" href="/admin/settings/email">
                Set up e-mail
              </Button>
            )
          }
        >
          The shop cannot send e-mails yet. Until then only the bell rings.
        </Alert>
      )}
      <fieldset disabled={!canEdit} className="grid min-w-0 items-start gap-4 md:grid-cols-[15rem_minmax(0,1fr)_auto]">
        <SelectField form={form} name="from" label="Tell us about" options={FROM} />
        <FormField form={form} name="emails" label="E-mails to">
          {(f) => <TagsInput {...f} disabled={f.disabled || isOff} placeholder={f.value.length ? 'Another address, then Enter' : 'All Super Admins'} />}
        </FormField>
        {canEdit && (
          <Button type="submit" loading={form.saving} className="md:mt-7">
            Save
          </Button>
        )}
      </fieldset>
    </Form>
  );
}
