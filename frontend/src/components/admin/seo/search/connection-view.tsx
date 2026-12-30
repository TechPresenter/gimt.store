'use client';

import { Search, Unplug } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form, FormField, FormLayout, FormSection, TextField } from '@/components/admin/kit/form';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FileDrop } from '@/components/ui/file-drop';
import { Textarea } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { errorMessage } from '@/lib/api-client';
import type { SeoGoogle, SeoGoogleCheck } from '@/types/seo';
import { CardFooter, CheckAnswer, CheckButton, ConnectionPill, CopyText, Guide, keepHint, KeysNote, LastCheck, Outside } from '../../integrations/parts';
import { LocalNote } from '../shared';

interface ConnectionProps {
  google: SeoGoogle;
  onChange: (google: SeoGoogle) => void;
  reload: () => void;
}

export function ConnectionView(props: ConnectionProps) {
  const { google } = props;
  return (
    <>
      {!google.is_public && <LocalNote url={google.shop_url} className="mb-4">You can connect Search Console already if the website is known to Google; the numbers are then those of the website chosen below.</LocalNote>}
      <FormLayout aside={<Steps email={google.client_email} />}>
        {/* A new start after every save: the key field is empty again and the stored address is shown. */}
        <ConnectionForm key={`${google.client_email}|${google.site}|${google.connection.has_private_key}`} {...props} />
      </FormLayout>
    </>
  );
}

function ConnectionForm({ google, onChange, reload }: ConnectionProps) {
  const { connection, site, can_change } = google;
  const confirm = useConfirm();
  const toast = useToast();
  const [result, setResult] = useState<SeoGoogleCheck | null>(null);
  const [checking, setChecking] = useState(false);
  const isSaved = connection.has_private_key;
  const form = useAdminForm({
    initial: { service_account: '', site },
    save: (values) => adminApi.put<SeoGoogle>('/seo/google', values),
    savedMessage: 'Connection saved',
    onSaved: onChange,
  });

  async function check() {
    setChecking(true);
    try {
      const answer = await adminApi.post<SeoGoogleCheck>('/seo/google/check');
      setResult(answer);
    } catch (error) {
      setResult({ ok: false, message: errorMessage(error), sites: [], site });
    } finally {
      setChecking(false);
      reload();
    }
  }

  // A key that was just saved is tried out at once; Google also tells which websites it may read.
  const first = useRef(check);
  useEffect(() => {
    if (isSaved && can_change && !connection.check) void first.current();
  }, [isSaved, can_change, connection.check]);

  async function readFile(file: File | undefined) {
    if (!file) return;
    form.set('service_account', await file.text());
  }
  const disconnect = () =>
    confirm({
      title: 'Disconnect Search Console?',
      text: 'The key is deleted here. Nothing changes at Google, and you can connect again at any time.',
      confirmLabel: 'Disconnect',
      danger: true,
      run: async () => {
        onChange(await adminApi.del<SeoGoogle>('/seo/google/search'));
        toast.success('Search Console disconnected');
      },
    });

  return (
    <Form form={form}>
      <FormSection title="Google Search Console" icon={Search} description={isSaved ? undefined : 'Free, and only for reading'} action={isSaved && <ConnectionPill connection={connection} />}>
        {!can_change && <KeysNote />}
        <fieldset disabled={!can_change} className="grid min-w-0 gap-4">
          <FormField form={form} name="service_account" label={isSaved ? 'New JSON key' : 'JSON key of the service account'} required={!isSaved} hint={isSaved ? keepHint(can_change) : 'The file from step 3. It is kept encrypted and never shown again.'}>
            {(f) => <Textarea rows={5} spellCheck={false} autoComplete="off" value={f.value} disabled={f.disabled} placeholder={'{\n  "type": "service_account",\n  …'} onChange={(e) => f.onChange(e.target.value)} className="font-mono text-[13px]" />}
          </FormField>
          <FileDrop label="Or choose the file" accept=".json,application/json" maxBytes={10_000} files={[]} disabled={!can_change || form.saving} onChange={(files) => void readFile(files[0])} />
          <TextField form={form} name="site" label="Website in Search Console" list="seo-sites" placeholder="gimt.store" hint="As Search Console names it: gimt.store for a domain, or https://www.gimt.store/ for one address. Leave it empty and it is found by itself when the key may read only one." />
          <datalist id="seo-sites">
            {result?.sites.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </fieldset>
        {can_change && (
          <div className="grid gap-4">
            {result ? <CheckAnswer result={result} /> : <LastCheck check={connection.check} />}
            <CardFooter form={form} saveLabel={isSaved ? 'Save' : 'Connect'}>
              {isSaved && (
                <>
                  <CheckButton busy={checking} disabled={form.saving || form.dirty} onClick={() => void check()}>
                    Check connection
                  </CheckButton>
                  <Button variant="ghost" icon={<Unplug size={16} />} onClick={() => void disconnect()}>
                    Disconnect
                  </Button>
                </>
              )}
            </CardFooter>
          </div>
        )}
        {!isSaved && !can_change && <Alert tone="warning">Search Console is not connected yet. Please ask a Super Admin.</Alert>}
      </FormSection>
    </Form>
  );
}

const Steps = ({ email }: { email: string | null }) => (
  <Guide
    title="How to connect"
    steps={[
      <>
        Add the shop in <Outside href="https://search.google.com/search-console">Google Search Console</Outside> and confirm that it is yours, if you have not done so.
      </>,
      <>
        In the <Outside href="https://console.cloud.google.com/apis/library/searchconsole.googleapis.com">Google Cloud Console</Outside> create a project and enable the “Google Search Console API”.
      </>,
      <>
        Under “IAM &amp; Admin → Service Accounts” create an account without any role. Open it, then “Keys → Add key → Create new key → JSON”. A file is downloaded.
      </>,
      <>
        In Search Console open “Settings → Users and permissions → Add user”, enter the e-mail address of the service account and choose “Full”.
        {email && (
          <span className="mt-2 block">
            <CopyText text={email} label="Copy" />
          </span>
        )}
      </>,
      <>Paste the content of the file here and press “Connect”.</>,
    ]}
  >
    New websites have no numbers for the first days. Google shows them with two or three days delay.
  </Guide>
);
