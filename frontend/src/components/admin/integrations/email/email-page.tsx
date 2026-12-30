'use client';

import { Send } from 'lucide-react';
import { useState } from 'react';
import { FormLayout } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { EmailServer } from '@/types/admin';
import { Facts } from '../../ops/shared';
import { CheckAnswer, checkSaved, ConnectionPill, Guide, Outside, useCheck } from '../parts';
import { DnsCard } from './dns-card';
import { providerOf } from './providers';
import { QueueCard } from './queue-card';
import { ServerForm } from './server-form';

export function EmailPage() {
  const server = useAdminData<EmailServer>('/settings/email');
  return (
    <>
      <PageHeader title="E-mail server" badge={server.data && <ConnectionPill connection={server.data.connection} />} />
      <Loaded of={server}>{(data) => <Content data={data} onSaved={server.setData} onChange={server.reload} />}</Loaded>
    </>
  );
}

function Content({ data, onSaved, onChange }: { data: EmailServer; onSaved: (data: EmailServer) => void; onChange: () => void }) {
  const [version, setVersion] = useState(0);
  const [picked, setPicked] = useState(data.settings.provider);
  const provider = providerOf(picked);

  function saved(next: EmailServer) {
    onSaved(next);
    setPicked(next.settings.provider);
    setVersion(version + 1);
    checkSaved(next.connection, '/settings/email/check', { ...next.settings, pass: '' }, onChange);
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {data.in_force.driver === 'log' && (
        <Alert tone="warning" title="Your customers do not get any e-mails yet">
          E-mails are only written to a file on the server. Enter your e-mail account below, press “Check connection” and save.
        </Alert>
      )}
      <FormLayout
        aside={
          <>
            <InForce data={data} />
            <Guide title={`How to set up ${provider.value === 'custom' ? 'your provider' : provider.name}`} steps={provider.steps}>
              {provider.link && <Outside href={provider.link.href}>{provider.link.label}</Outside>}
            </Guide>
          </>
        }
      >
        <ServerForm key={version} server={data} onSaved={saved} onProvider={setPicked} />
        <DnsCard key={data.in_force.from} from={data.in_force.from} />
      </FormLayout>
      <QueueCard queue={data.queue} onChange={onChange} />
    </div>
  );
}

/** What sends mail at this moment, and a test of exactly that. */
function InForce({ data: { connection, in_force } }: { data: EmailServer }) {
  const { can, user } = useAdmin();
  const [email, setEmail] = useState(user.email);
  const test = useCheck();
  const way = { log: 'A file on the server', mail: 'The mail program of the server', smtp: in_force.host }[in_force.driver];
  return (
    <Card>
      <CardHeader title="In use now" icon={<Send size={20} />} />
      <Facts
        rows={[
          ['Sent through', way],
          ['Settings from', connection.source === 'panel' ? 'This page' : 'The file on the server'],
          ['Sender', `${in_force.from_name} <${in_force.from}>`],
          ['Answers go to', in_force.reply_to],
        ]}
      />
      {can('settings', 'edit') && (
        <form
          noValidate
          className="mt-4 grid gap-3 border-t border-line pt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void test.run('/settings/test-email', { email: email.trim() });
          }}
        >
          <Field label="Send a test e-mail to" hint="Uses the saved settings, not what you are typing.">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Button type="submit" variant="outline" loading={test.busy} disabled={!email.trim()} icon={<Send size={16} />}>
            Send test e-mail
          </Button>
          <CheckAnswer result={test.result} />
        </form>
      )}
    </Card>
  );
}
