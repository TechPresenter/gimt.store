'use client';

import { FileSearch, Globe, KeyRound, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ErrorState } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { shortDate } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { dateTime } from '@/lib/format';
import type { SeoFieldData, SeoVitals } from '@/types/seo';
import { useSync } from '../backlinks/use-sync';
import { readable, useCanEditSeo } from '../shared';
import { KeyPanel } from './key-panel';
import { METRICS } from './metrics';
import { HistoryCard, ON_DEVICE, RatedValue, VitalTiles, type CoreVital, type Device } from './vital-parts';

/** What Google knows from people who use Chrome: the numbers it ranks by. */
export function GoogleVitals({ device }: { device: Device }) {
  const vitals = useAdminData<SeoVitals>('/seo/vitals');
  const canEdit = useCanEditSeo();
  const [path, setPath] = useState('');
  const [isKeyOpen, setKeyOpen] = useState(false);
  const { data, error, reload } = vitals;
  const sync = useSync('vitals', { before: data?.sync, done: 'The numbers of Google are up to date.', onDone: reload });
  const isReady = !!data?.is_public && data.has_key;
  const pages = data?.pages ?? [];
  const chosen = pages.find((page) => page.path === path) ?? pages[0];
  const numbers = chosen?.[device];
  const hasNumbers = !!numbers?.metrics.length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <ChartCard
        title="Measured by Google"
        icon={<Globe />}
        description={hasNumbers && chosen ? `${chosen.name}, people with Chrome ${ON_DEVICE[device]}${numbers.to ? `, 28 days up to ${shortDate(numbers.to)}` : ''}` : 'From people who visit the shop with Chrome'}
        flush
        action={
          isReady &&
          canEdit && (
            <Button size="sm" variant="outline" icon={<RefreshCw size={15} />} loading={sync.busy} onClick={() => void sync.run()}>
              Ask Google now
            </Button>
          )
        }
      >
        {data?.sync.message && isReady && (
          <Alert tone="warning" title="Google did not answer as expected" className="mx-4.5 mb-4.5">
            {data.sync.message} The next try is on {dateTime(data.sync.next_at)}.
          </Alert>
        )}
        {error ? (
          <ErrorState compact message={error.message} onRetry={reload} />
        ) : !data ? (
          <Skeleton className="mx-4.5 mb-4.5 h-40 rounded-xl" />
        ) : hasNumbers ? (
          <VitalTiles label="Speed measured by Google" numbers={numbers.metrics} />
        ) : (
          <NoNumbers data={data} device={device} asked={numbers ?? null} onKey={() => setKeyOpen(true)} />
        )}
      </ChartCard>
      {hasNumbers && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
          <HistoryCard
            title="Google’s values by week"
            description={`${chosen?.name}; each point covers the 28 days before it`}
            weeks={numbers.history.map(({ to, ...values }) => ({ ...values, label: shortDate(to).split(',')[0]!, title: `28 days up to ${shortDate(to)}` }))}
          />
          <Pages pages={pages} device={device} chosen={chosen?.path ?? ''} onChoose={setPath} />
        </div>
      )}
      {isKeyOpen && <KeyPanel onClose={() => setKeyOpen(false)} onSaved={reload} />}
    </div>
  );
}

function NoNumbers({ data: { is_public, has_key }, device, asked, onKey }: { data: SeoVitals; device: Device; asked: SeoFieldData | null; onKey: () => void }) {
  if (!is_public) return <EmptyState compact icon={<Globe />} title="Google has no numbers yet" text="They begin some weeks after the shop runs on its own domain, when enough people have visited it." />;
  if (!has_key) {
    return (
      <EmptyState
        compact
        icon={<KeyRound />}
        title="A free key from Google is missing"
        text="With it the panel fetches once a day what Google knows about the speed of the shop. It is the same key as for the tests."
        action={
          <Button icon={<KeyRound size={16} />} onClick={onKey}>
            Google key
          </Button>
        }
      />
    );
  }
  if (!asked) return <EmptyState compact icon={<RefreshCw />} title="Google was not asked yet" text="This happens by itself once a day. The first numbers arrive within the next minutes." />;
  return <EmptyState compact icon={<Globe />} title={`Too few visitors ${ON_DEVICE[device]}`} text="This is no error. Google shows numbers as soon as enough people with Chrome have visited the shop within 28 days. Until then the numbers of your shop above tell the same." />;
}

interface Row extends Record<CoreVital, number | null> {
  name: string;
  path: string;
  isKnown: boolean;
}

const valueOf = (data: SeoFieldData | null, name: CoreVital) => data?.metrics.find((metric) => metric.name === name)?.p75 ?? null;

/** The whole shop first, then the slowest pages. */
function Pages({ pages, device, chosen, onChoose }: { pages: SeoVitals['pages']; device: Device; chosen: string; onChoose: (path: string) => void }) {
  const rows = pages
    .map((page): Row => ({ name: page.name, path: page.path, isKnown: !!page[device]?.metrics.length, lcp: valueOf(page[device], 'lcp'), inp: valueOf(page[device], 'inp'), cls: valueOf(page[device], 'cls') }))
    .sort((a, b) => Number(!!a.path) - Number(!!b.path) || (b.lcp ?? -1) - (a.lcp ?? -1));
  const value = (name: CoreVital, header: string): AdminColumn<Row> => ({ key: name, header, align: 'right', cell: (row) => <RatedValue name={name} value={row[name]} /> });
  const columns: AdminColumn<Row>[] = [
    {
      key: 'name',
      header: 'Page',
      phone: 'title',
      cell: (row) => (
        <>
          {row.isKnown ? (
            <button type="button" aria-pressed={row.path === chosen} onClick={() => onChoose(row.path)} className="text-left font-semibold text-ink-950 hover:text-brand-700 aria-pressed:text-brand-700">
              {row.name}
            </button>
          ) : (
            <span className="font-medium text-ink-600">{row.name}</span>
          )}
          {!row.isKnown ? (
            <span className="block text-xs text-ink-500">Too few visitors</span>
          ) : (
            row.path && (
              <span title={readable(row.path)} className="line-clamp-1 text-xs break-all text-ink-500">
                {readable(row.path)}
              </span>
            )
          )}
        </>
      ),
    },
    value('lcp', 'Content'),
    value('inp', 'Tap'),
    value('cls', 'Jumps'),
  ];
  return (
    <ChartCard title="Pages in Google’s numbers" icon={<FileSearch />} help={`Content: ${METRICS.lcp.label.toLowerCase()}. Tap: ${METRICS.inp.label.toLowerCase()}. Jumps: ${METRICS.cls.label.toLowerCase()}.`} flush>
      <div className="border-t border-line">
        <DataTable caption="Values of Google by page" rows={rows} columns={columns} rowKey={(row) => row.path} rowClass={(row) => row.path === chosen && 'bg-brand-50/60'} />
      </div>
    </ChartCard>
  );
}
