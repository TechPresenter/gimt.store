'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Loaded } from '@/components/admin/kit/states';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { number, plural } from '@/lib/format';
import type { WhatsAppOverview } from '@/types/admin';
import { checkSaved, ConnectionPill } from '../parts';
import { ConnectionTab } from './connection-tab';
import { ConsentTab } from './consent-tab';
import { LogTab } from './log-tab';
import { MessageTab } from './message-tab';

const TABS = [
  { value: 'connection', label: 'Connection' },
  { value: 'messages', label: 'Messages by event' },
  { value: 'log', label: 'Log' },
  { value: 'consent', label: 'Consent and opt-outs' },
];

export function WhatsAppPage() {
  const overview = useAdminData<WhatsAppOverview>('/whatsapp');
  return (
    <>
      <PageHeader title="WhatsApp" badge={overview.data && <ConnectionPill connection={overview.data.connection} />} />
      <Loaded of={overview}>{(data) => <Content data={data} onSaved={overview.setData} onChange={overview.reload} />}</Loaded>
    </>
  );
}

function Content({ data, onSaved, onChange }: { data: WhatsAppOverview; onSaved: (data: WhatsAppOverview) => void; onChange: () => void }) {
  const wanted = useSearchParams().get('tab');
  const [first] = useState(data.connection.source === 'panel' ? 'messages' : 'connection');
  const tab = TABS.find((entry) => entry.value === wanted)?.value ?? first;
  // The filters of one tab mean nothing on another, so only the tab stays in the address.
  const show = (next: string) => history.replaceState(null, '', `${location.pathname}?tab=${next}`);
  function saved(next: WhatsAppOverview) {
    onSaved(next);
    checkSaved(next.connection, '/whatsapp/check', { api_key: '' }, onChange);
  }
  const { waiting, sent_today, sent, failed, skipped } = data.messages;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <StatRow>
        <StatCard label="Sent today" value={number(sent_today)} note={`${number(sent)} in the last 7 days`} />
        <StatCard label="Waiting" value={number(waiting)} note={waiting ? 'Sent within a few minutes' : 'Everything is sent'} />
        <StatCard label="Failed" value={number(failed)} note={skipped ? `and ${number(skipped)} without consent` : 'In the last 7 days'} />
        <StatCard label="Messages switched on" value={number(data.active_rules)} note={data.active_rules ? plural(data.active_rules, 'event') : 'None yet'} />
      </StatRow>
      <Tabs defaultValue={tab} value={tab} onChange={show}>
        <TabList look="page" label="WhatsApp" tabs={TABS} className="mb-4" />
        {TABS.map(({ value }) => (
          <TabPanel key={value} value={value}>
            {value === tab && { connection: <ConnectionTab overview={data} onSaved={saved} onNext={() => show('messages')} />, messages: <MessageTab overview={data} onConnect={() => show('connection')} onChange={onChange} />, log: <LogTab onChange={onChange} />, consent: <ConsentTab consents={data.consents} onChange={onChange} /> }[value]}
          </TabPanel>
        ))}
      </Tabs>
    </div>
  );
}
