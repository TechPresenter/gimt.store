'use client';

import { Globe, Unplug } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form, FormField, TextField } from '@/components/admin/kit/form';
import { ErrorState } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { AdminSettings, CheckResult } from '@/types/admin';
import type { SeoBing } from '@/types/seo';
import { CardFooter, CheckAnswer, CheckButton, keepHint, LastCheck, Outside, SecretInput, useCheck } from '../../integrations/parts';
import { REFUSED, ServiceCard, type ServiceState } from '../../integrations/service-card';
import { BASE } from './names';

interface BingCardProps {
  /** Verification code in the pages of the shop. */
  code: string;
  codeState: ServiceState;
  onSettings: (settings: AdminSettings) => void;
}

const stateOf = ({ source, check }: SeoBing['connection']): ServiceState | null => (source === 'none' ? null : !check ? { tone: 'blue', label: 'Key is saved' } : check.ok ? { tone: 'mint', label: 'Connected' } : REFUSED);

/** Bing Webmaster Tools on the page of the integrations: the public code and the secret key together. */
export function BingCard({ code, codeState, onSettings }: BingCardProps) {
  const canLook = useAdmin().can('seo');
  const bing = useAdminData<SeoBing>(canLook ? '/seo/bing' : null);
  // After a key was saved or removed the form starts again, so that the field of the key is empty.
  const [round, setRound] = useState(0);
  const checker = useCheck();
  const check = () => void checker.run('/seo/bing/check').then(bing.reload);
  const replace = (next: SeoBing) => {
    bing.setData(next);
    checker.clear();
    setRound(round + 1);
  };
  return (
    <ServiceCard id="bing" icon={Globe} colors={['#0f766e', '#22d3ee']} name="Bing Webmaster Tools" state={canLook && !bing.data ? null : ((bing.data && stateOf(bing.data.connection)) ?? codeState)} text="Confirms the shop and finds links to it." help="With the code Bing knows that the shop is yours; with the key this panel shows which websites link to it. Bing also supplies results to other search engines and AI assistants.">
      {bing.error ? (
        <ErrorState compact message={bing.error.message} onRetry={bing.reload} />
      ) : canLook && !bing.data ? (
        <Skeleton className="h-52 rounded-xl" />
      ) : (
        <BingForm
          key={round}
          code={code}
          bing={bing.data}
          onSettings={onSettings}
          result={checker.result}
          isChecking={checker.busy}
          onCheck={check}
          onKey={(next) => {
            replace(next);
            // The first check tries the key out and finds the shop in the Bing account.
            check();
          }}
          onRemoved={replace}
        />
      )}
    </ServiceCard>
  );
}

interface BingFormProps extends Omit<BingCardProps, 'codeState'> {
  /** null = this person may not look at SEO. */
  bing: SeoBing | null;
  result: CheckResult | null;
  isChecking: boolean;
  onCheck: () => void;
  onKey: (bing: SeoBing) => void;
  onRemoved: (bing: SeoBing) => void;
}

function BingForm({ code, bing, result, isChecking, onSettings, onCheck, onKey, onRemoved }: BingFormProps) {
  const canEdit = useAdmin().can('settings', 'edit');
  const confirm = useConfirm();
  const toast = useToast();
  const isSaved = !!bing?.connection.has_api_key;
  const canChange = !!bing?.can_change;

  const form = useAdminForm<{ verification: { bing: string }; api_key: string }, SeoBing | null>({
    initial: { verification: { bing: code }, api_key: '' },
    // The key comes last: once it is saved, the form starts again.
    save: async ({ verification, api_key }, saved) => {
      if (verification.bing !== saved.verification.bing) onSettings(await adminApi.put<AdminSettings>('/settings', { verification }));
      return api_key.trim() ? adminApi.put<SeoBing>('/seo/bing', { api_key: api_key.trim() }) : null;
    },
    savedMessage: 'Bing saved',
    onSaved: (saved) => saved && onKey(saved),
  });

  const remove = () =>
    confirm({
      title: 'Remove the Bing key?',
      text: 'The key is deleted here, and no new links are fetched from Bing. Links that are on the list already stay, and so does the code.',
      confirmLabel: 'Remove key',
      danger: true,
      run: async () => {
        onRemoved(await adminApi.del<SeoBing>('/seo/bing'));
        toast.success('Bing key removed');
      },
    });

  return (
    <Form form={form} className="mt-auto">
      <fieldset disabled={!canEdit} className="@container min-w-0">
        <div className="grid gap-4 @md:grid-cols-2">
          <TextField form={form} name="verification.bing" label="Bing code" maxLength={120} hint={<>From the HTML meta tag of <Outside href="https://www.bing.com/webmasters">Bing Webmaster Tools</Outside>, only the part inside content.</>} />
          {bing && (
            <FormField form={form} name="api_key" label={isSaved ? 'New API key' : 'API key'} disabled={!canChange} hint={isSaved ? keepHint(canChange) : 'Free: in Bing Webmaster Tools under Settings, API access, API key. Kept encrypted and never shown again.'}>
              {(field) => <SecretInput {...field} stored={isSaved} ending={bing.connection.api_key_ending} />}
            </FormField>
          )}
        </div>
      </fieldset>
      <div className="mt-4 grid gap-4">
        {isSaved && (result ? <CheckAnswer result={result} /> : <LastCheck check={bing.connection.check} />)}
        {canEdit ? (
          <CardFooter form={form}>
            {isSaved && canChange && (
              <>
                <CheckButton busy={isChecking} disabled={form.saving || form.dirty} onClick={onCheck}>
                  Check
                </CheckButton>
                <Button variant="ghost" icon={<Unplug size={16} />} onClick={() => void remove()}>
                  Remove key
                </Button>
              </>
            )}
            {bing && <LinksButton />}
          </CardFooter>
        ) : (
          bing && (
            <div className="border-t border-line pt-4">
              <LinksButton />
            </div>
          )
        )}
      </div>
    </Form>
  );
}

const LinksButton = () => (
  <Button variant="ghost" href={BASE}>
    Backlinks
  </Button>
);
