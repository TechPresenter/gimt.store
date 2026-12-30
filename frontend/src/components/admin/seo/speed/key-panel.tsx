'use client';

import { Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { FormField } from '@/components/admin/kit/form';
import { SlideOver, SlideOverForm } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { SeoGoogle } from '@/types/seo';
import { Guide, keepHint, KeysNote, Outside, SecretInput } from '../../integrations/parts';

interface KeyPanelProps {
  onClose: () => void;
  onSaved: () => void;
}

export function KeyPanel(props: KeyPanelProps) {
  const google = useAdminData<SeoGoogle>('/seo/google');
  if (google.data?.can_change) return <KeyForm {...props} google={google.data} />;
  return (
    <SlideOver open onClose={props.onClose} title="Google key for the speed">
      <Loaded of={google}>{({ connection }) => (
          <div className="grid gap-3 text-sm">
            <KeysNote />
            <p>{connection.has_pagespeed_key ? 'A key is saved.' : 'No key is saved. Tests use the small free share that Google allows without one, and Google’s numbers of real visitors are not fetched.'}</p>
          </div>
        )}
      </Loaded>
    </SlideOver>
  );
}

function KeyForm({ onClose, onSaved, google: { connection, site } }: KeyPanelProps & { google: SeoGoogle }) {
  const confirm = useConfirm();
  const isSaved = connection.has_pagespeed_key;
  const done = () => {
    onSaved();
    onClose();
  };
  const form = useAdminForm({
    initial: { pagespeed_key: '' },
    check: (values): Record<string, string> => (values.pagespeed_key.trim() ? {} : { pagespeed_key: 'Paste the key from Google.' }),
    save: (values) => adminApi.put('/seo/google', { ...values, site }),
    savedMessage: 'Key saved',
    onSaved: done,
  });
  async function remove() {
    const text = 'Tests then use the small free share that Google allows without a key, and Google’s numbers of real visitors are no longer fetched.';
    if (await confirm({ title: 'Remove the key?', text, confirmLabel: 'Remove key', danger: true, run: () => adminApi.del('/seo/google/speed') })) done();
  }
  return (
    <SlideOverForm
      open
      onClose={onClose}
      form={form}
      title="Google key for the speed"
      saveLabel="Save key"
      extra={
        isSaved && (
          <Button variant="ghost" icon={<Trash2 size={16} />} onClick={() => void remove()}>
            Remove
          </Button>
        )
      }
    >
      <FormField form={form} name="pagespeed_key" label="Google API key" hint={isSaved ? keepHint(true) : 'Free. It is kept encrypted and never shown again.'}>
        {(f) => <SecretInput {...f} stored={isSaved} ending={connection.pagespeed_key_ending} />}
      </FormField>
      <Guide
        title="Where do I get the key?"
        steps={[
          <>
            Open the <Outside href="https://console.cloud.google.com/apis/library/pagespeedonline.googleapis.com">Google Cloud Console</Outside>, choose or create a project and enable the “PageSpeed Insights API” for the tests.
          </>,
          <>
            In the same project enable the <Outside href="https://console.cloud.google.com/apis/library/chromeuxreport.googleapis.com">Chrome UX Report API</Outside> for the numbers of real visitors.
          </>,
          <>Under “APIs &amp; Services → Credentials” press “Create credentials → API key”.</>,
          <>Open the new key and limit it to these two, so that nobody can use it for something else.</>,
        ]}
      />
    </SlideOverForm>
  );
}
