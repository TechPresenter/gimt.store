'use client';

import { ChartSpline, ToggleRight, Unplug, Video } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form, FormField, FormLayout, FormSection, TextField } from '@/components/admin/kit/form';
import { Loaded } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { date, dateTime } from '@/lib/format';
import type { AdminSettings } from '@/types/admin';
import type { ClarityState } from '@/types/clarity';
import { CardFooter, CheckAnswer, CheckButton, ConnectionPill, Guide, keepHint, KeysNote, LastCheck, Outside, SecretInput, useCheck } from '../../integrations/parts';
import { ServiceForm } from '../../integrations/service-card';
import { AgeNotice } from './waiting';

const PATH = '/analytics/clarity';

interface SetupProps {
  state: ClarityState;
  /** Brings the state and the numbers again. */
  onChange: () => void;
}

export function Setup({ state, onChange }: SetupProps) {
  return (
    <>
      <AgeNotice state={state} />
      <FormLayout
        aside={
          <>
            <Steps />
            <Facts state={state} />
          </>
        }
      >
        {useAdmin().can('settings') && <ProjectForm onChange={onChange} />}
        <TokenForm key={`${state.connection.has_token}|${state.connection.token_ending}`} state={state} onChange={onChange} />
      </FormLayout>
    </>
  );
}

/** The public part: with it the shop loads Clarity. */
function ProjectForm({ onChange }: { onChange: () => void }) {
  const settings = useAdminData<AdminSettings>('/settings');
  return (
    <FormSection title="1. Recording in the shop" icon={Video} help="With the project ID the shop loads Clarity, but only for visitors who agree to cookies.">
      <Loaded of={settings} skeleton={<Skeleton className="h-32 rounded-xl" />}>
        {({ analytics }) => (
          <ServiceForm
            savedMessage="Project ID saved"
            initial={{ analytics: { clarity_id: analytics.clarity_id } }}
            onSaved={(next) => {
              settings.setData(next);
              onChange();
            }}
          >
            {(form) => <TextField form={form} name="analytics.clarity_id" label="Project ID" maxLength={30} autoComplete="off" spellCheck={false} hint="The letters after “projects/view/” in the address of your project." />}
          </ServiceForm>
        )}
      </Loaded>
    </FormSection>
  );
}

/** The secret part: with it the numbers come into the panel. */
function TokenForm({ state, onChange }: SetupProps) {
  const { connection, can_change, calls } = state;
  const isSaved = connection.has_token;
  const check = useCheck();
  const confirm = useConfirm();
  const toast = useToast();
  const form = useAdminForm({
    initial: { token: '' },
    save: (values) => adminApi.put<ClarityState>(`${PATH}/connection`, values),
    savedMessage: 'Token saved',
    onSaved: onChange,
  });
  const disconnect = () =>
    confirm({
      title: 'Disconnect Clarity?',
      text: 'The token is deleted here and no new numbers arrive. The numbers of the past stay, and Clarity goes on recording until you remove the project ID.',
      confirmLabel: 'Disconnect',
      danger: true,
      run: async () => {
        await adminApi.del(`${PATH}/connection`);
        toast.success('Clarity disconnected');
        onChange();
      },
    });

  return (
    <Form form={form}>
      <FormSection title="2. Numbers in this panel" icon={ChartSpline} help="With a token of the Data Export API the shop fetches the numbers once a day and keeps them for 400 days." action={<ConnectionPill connection={connection} />}>
        {!can_change && <KeysNote />}
        <fieldset disabled={!can_change} className="grid min-w-0 gap-4">
          <FormField form={form} name="token" label={isSaved ? 'New API token' : 'API token'} required={!isSaved} hint={isSaved ? keepHint(can_change) : 'It is kept encrypted and never shown again.'}>
            {(field) => <SecretInput {...field} stored={isSaved} ending={connection.token_ending} />}
          </FormField>
        </fieldset>
        {can_change && (
          <div className="grid gap-4">
            {check.result ? <CheckAnswer result={check.result} /> : <LastCheck check={connection.check} />}
            <CardFooter form={form} saveLabel={isSaved ? 'Save' : 'Connect'}>
              {isSaved && (
                <>
                  <CheckButton busy={check.busy} disabled={form.saving || form.dirty || !calls.left} onClick={() => void check.run(`${PATH}/check`).then(onChange)}>
                    Check token
                  </CheckButton>
                  <Button variant="ghost" icon={<Unplug size={16} />} onClick={() => void disconnect()}>
                    Disconnect
                  </Button>
                </>
              )}
            </CardFooter>
          </div>
        )}
      </FormSection>
    </Form>
  );
}

const Steps = () => (
  <Guide
    title="How to connect"
    steps={[
      <>
        Sign in at <Outside href="https://clarity.microsoft.com/">clarity.microsoft.com</Outside> and create a project with the address of the shop. It is free.
      </>,
      <>The address of the project contains its ID: <span className="break-all">clarity.microsoft.com/projects/view/<b>abcd1234ef</b>/dashboard</span>. Enter it under “Project ID”.</>,
      <>In Clarity open Settings, then Data Export, and choose “Generate new API token”. Only an administrator of the project can do this.</>,
      <>Enter the token under “API token” and press “Connect”.</>,
    ]}
  >
    Recordings and heatmaps stay with Microsoft and open there. Clarity does not allow other programs to show them.
  </Guide>
);

function Facts({ state }: { state: ClarityState }) {
  const facts: [string, string][] = [
    ['Loads in the shop', state.is_running ? 'Yes, after consent' : !state.project_id ? 'No, the project ID is missing' : !state.is_counting ? 'No, visitor statistics are switched off' : 'Starts when the shop is online'],
    ['Requests today', `${state.calls.left} of ${state.calls.limit} left`],
    ...(state.next_fetch_at ? ([['Next numbers', dateTime(state.next_fetch_at)]] satisfies [string, string][]) : []),
    ...(state.token_expires_at ? ([['Token ends', date(state.token_expires_at)]] satisfies [string, string][]) : []),
    ...(state.first_day && state.last_day ? ([['Stored days', `${date(state.first_day)} to ${date(state.last_day)}`]] satisfies [string, string][]) : []),
  ];
  return (
    <FormSection title="State" icon={ToggleRight}>
      <dl className="grid gap-2.5 text-sm">
        {facts.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-4">
            <dt className="text-ink-600">{name}</dt>
            <dd className="text-right font-medium text-ink-950">{value}</dd>
          </div>
        ))}
      </dl>
    </FormSection>
  );
}
