'use client';

import { CalendarClock, DatabaseZap, FileSearch, ListChecks, Search, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ConnectPrompt } from '@/components/admin/kit/connect-prompt';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminList, type AdminList } from '@/lib/admin/use-admin-list';
import type { SeoIndexing, SeoIndexPage } from '@/types/seo';
import { nextTime, SyncButton, SyncNotes, syncText } from '../rankings/sync';
import { useCanEditSeo } from '../shared';
import { PageTable, type PageFilter } from './page-table';
import { SettingsPanel } from './settings-panel';
import { Development, IndexShare, Kinds, Reasons } from './summary';

export function IndexingPage() {
  const canEdit = useCanEditSeo();
  const overview = useAdminData<SeoIndexing>('/seo/indexing');
  const list = useAdminList<SeoIndexPage, unknown, PageFilter>('/seo/indexing/pages', { filters: ['state', 'kind'], defaults: { sort: 'checked' } });
  const options = usePanel<never>();
  const { data } = overview;
  const refresh = () => {
    overview.reload();
    list.reload();
  };
  return (
    <>
      <PageHeader
        title="Indexing"
        actions={
          data && (
            <>
              <Button variant="outline" icon={<SlidersHorizontal size={16} />} onClick={() => options.show(null)}>
                Options
              </Button>
              {canEdit && data.is_connected && <SyncButton part="indexing" label="Check now" nothing={data.today.left ? 'Every page was checked a short time ago.' : 'All questions of today are used. The next pages follow tomorrow.'} onDone={refresh} />}
            </>
          )
        }
      />
      <Loaded of={overview}>
        {(indexing) =>
          indexing.checked ? (
            <Result data={indexing} list={list} onChange={overview.reload} />
          ) : indexing.is_connected ? (
            <div className="grid gap-4">
              <SyncNotes isConnected sync={indexing.sync} what="New answers" />
              <Card className="rounded-panel!">
                <EmptyState
                  icon={<CalendarClock />}
                  title="No page was checked yet"
                  text={indexing.settings.is_on ? `The first pages are checked ${nextTime(indexing.sync)}, or at once with “Check now”. You then see here which pages Google knows.` : 'The daily check is switched off. Switch it on in the options, or start it once with “Check now”.'}
                />
              </Card>
            </div>
          ) : (
            <NotConnected />
          )
        }
      </Loaded>
      {data && <SettingsPanel key={options.key} open={options.open} onClose={options.close} settings={data.settings} pages={data.pages} onSaved={overview.reload} />}
    </>
  );
}

function Result({ data, list, onChange }: { data: SeoIndexing; list: AdminList<SeoIndexPage, PageFilter>; onChange: () => void }) {
  const table = useRef<HTMLDivElement>(null);
  const showTable = () => table.current?.scrollIntoView({ block: 'start' });
  // Links from other pages ask for a part of the list, which stands below the summary.
  useEffect(() => {
    if (['state', 'kind', 'q'].some((name) => new URLSearchParams(location.search).has(name))) showTable();
  }, []);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <SyncNotes isConnected={data.is_connected} sync={data.sync} what="New answers" />
      {!data.settings.is_on && data.is_connected && <Alert title="The daily check is switched off">The states below stay as they are until you ask about a page or switch the check on in the options.</Alert>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
        <IndexShare data={data} />
        <Development series={data.series} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Reasons
          states={data.states}
          onShow={(state) => {
            list.set({ state, kind: '', q: '' });
            showTable();
          }}
        />
        <Kinds
          kinds={data.kinds}
          onShow={(kind) => {
            list.set({ kind, state: '', q: '' });
            showTable();
          }}
        />
      </div>
      <div ref={table} className="scroll-mt-20">
        <PageTable list={list} data={data} onChecked={onChange} />
      </div>
      {data.is_connected && data.settings.is_on && <p className="text-[13px] text-ink-600">{syncText(data.sync, 'Checked')}.</p>}
    </div>
  );
}

const NotConnected = () => (
  <ConnectPrompt
    icon={<DatabaseZap />}
    title="See which pages Google knows"
    text="Only pages in the index of Google can appear in its results. Connect Google Search Console, and the shop asks about some of its pages every day. The connection is free."
    gains={[
      { icon: <FileSearch />, title: 'The state of every page', text: 'In the index or not, and when Google was last there.' },
      { icon: <ListChecks />, title: 'The reason in plain words', text: 'Why a page is missing, and what you can do about it.' },
      { icon: <TrendingUp />, title: 'The development', text: 'How many pages Google takes in, day by day.' },
    ]}
    action={
      <Button icon={<Search size={16} />} href="/admin/seo/search">
        Connect Search Console
      </Button>
    }
  />
);
