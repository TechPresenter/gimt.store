'use client';

import { ChartSpline, Lightbulb, Plus, Search, Target, TriangleAlert, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { ConnectPrompt } from '@/components/admin/kit/connect-prompt';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import type { SeoRankings } from '@/types/seo';
import { useCanEditSeo, useView, ViewNav } from '../shared';
import { AddPanel } from './add-panel';
import { Suggestions } from './suggestions';
import { Development, Groups, Numbers, type Period } from './summary';
import { nextTime, SyncButton, SyncNotes, syncText } from './sync';
import { WordList } from './word-list';

const BASE = '/admin/seo/rankings';
const VIEWS = [
  { value: 'words', label: 'Your words' },
  { value: 'suggestions', label: 'Suggestions from Google', help: 'Words for which people already saw the shop in the last 28 days. Those on places 4 to 20 come first, because a better title or text helps most there.' },
];

export function RankingsPage() {
  const view = useView(VIEWS);
  const canEdit = useCanEditSeo();
  const [period, setPeriod] = useState<Period>('90');
  const overview = useAdminData<SeoRankings>('/seo/rankings/overview', { days: period });
  const adding = usePanel<never>();
  const [changes, setChanges] = useState(0);
  const { data } = overview;
  const refresh = () => {
    overview.reload();
    setChanges((count) => count + 1);
  };
  const add = canEdit && (
    <Button icon={<Plus size={17} />} onClick={() => adding.show(null)}>
      Add words
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Rankings"
        actions={
          data && (
            <>
              {canEdit && data.is_connected && data.words > 0 && <SyncButton part="rankings" label="Fetch now" nothing="Google has no newer numbers. It is always two or three days behind." onDone={refresh} />}
              {add}
            </>
          )
        }
      />
      <ViewNav label="Rankings" base={BASE} views={VIEWS} active={view} />
      <Loaded of={overview}>
        {(rankings) => (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {view === 'suggestions' ? (
              rankings.is_connected ? (
                <Suggestions onAdded={overview.reload} />
              ) : (
                <Card className="rounded-panel!">
                  <EmptyState
                    icon={<Lightbulb />}
                    title="Suggestions need Search Console"
                    text="Once it is connected, this list shows the words people already find the shop with, and one click adds them. Until then you can type in the words yourself."
                    action={
                      <>
                        <Button icon={<Search size={16} />} href="/admin/seo/search">
                          Connect Search Console
                        </Button>
                        {canEdit && (
                          <Button variant="outline" onClick={() => adding.show(null)}>
                            Type in words
                          </Button>
                        )}
                      </>
                    }
                  />
                </Card>
              )
            ) : (
              <Words version={changes} rankings={rankings} period={period} onPeriod={setPeriod} isLoading={overview.loading} onChange={overview.reload} onAdd={() => adding.show(null)} />
            )}
          </div>
        )}
      </Loaded>
      {data && (
        <AddPanel key={adding.key} open={adding.open} onClose={adding.close} overview={data} onAdded={refresh} />
      )}
    </>
  );
}

interface WordsProps {
  rankings: SeoRankings;
  /** Changes with new words and new numbers, so that the list is read again. */
  version: number;
  period: Period;
  onPeriod: (period: Period) => void;
  isLoading: boolean;
  onChange: () => void;
  onAdd: () => void;
}

function Words({ rankings, version, period, onPeriod, isLoading, onChange, onAdd }: WordsProps) {
  const { is_connected, sync, until, words, waiting, totals, week_before, series } = rankings;
  if (!words) return <Start isConnected={is_connected} onAdd={onAdd} />;
  return (
    <>
      <SyncNotes isConnected={is_connected} sync={sync} what="New places" />
      {until && totals.words > 0 ? (
        <>
          <Numbers totals={totals} week_before={week_before} />
          <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-4 transition-opacity xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]', isLoading && 'opacity-60')}>
            <Development series={series} period={period} onPeriod={onPeriod} />
            <Groups totals={totals} week_before={week_before} until={until} />
          </div>
        </>
      ) : (
        is_connected && (
          <Card className="rounded-panel!">
            <EmptyState compact icon={<ChartSpline />} title="The first places are on their way" text={`The history of the last months is fetched ${nextTime(sync)}, or at once with “Fetch now”.`} />
          </Card>
        )
      )}
      <WordList key={version} overview={rankings} onChange={onChange} onAdd={onAdd} />
      {is_connected && (
        <p className="text-[13px] text-ink-600">
          {syncText(sync, 'Fetched')}.{waiting > 0 && ` ${plural(waiting, 'word is', 'words are')} still waiting for the first numbers.`} Google is always two or three days behind.
        </p>
      )}
    </>
  );
}

function Start({ isConnected, onAdd }: { isConnected: boolean; onAdd: () => void }) {
  const canEdit = useCanEditSeo();
  const add = canEdit && (
    <Button variant={isConnected ? 'primary' : 'outline'} icon={<Plus size={17} />} onClick={onAdd}>
      Add words
    </Button>
  );
  return (
    <ConnectPrompt
      icon={<TrendingUp />}
      title={isConnected ? 'Choose the words you want to follow' : 'See on which place Google shows the shop'}
      text={
        isConnected
          ? 'Type in the words people should find the shop with, or take them from the suggestions. The history of the last months is filled in by itself.'
          : 'Connect Google Search Console and choose the words that matter to you. The connection is free, and the numbers come from Google itself.'
      }
      gains={[
        { icon: <Target />, title: 'The place of every word', text: 'Today, a week ago, a month ago, and the best one so far.' },
        { icon: <Lightbulb />, title: 'Words close to the top', text: 'Where a better title or text brings the most visitors.' },
        { icon: <TriangleAlert />, title: 'Wrong pages', text: 'A note when Google shows another page than the one you want.' },
      ]}
      action={
        isConnected ? (
          <>
            {add}
            <Button variant="outline" icon={<Lightbulb size={16} />} href={`${BASE}/suggestions`}>
              See the suggestions
            </Button>
          </>
        ) : (
          <>
            <Button icon={<Search size={16} />} href="/admin/seo/search">
              Connect Search Console
            </Button>
            {add}
          </>
        )
      }
    />
  );
}
