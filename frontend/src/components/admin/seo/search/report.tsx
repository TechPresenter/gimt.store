'use client';

import { Search, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/input';
import { rangeText, shortDate } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminList, type AdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { number, percent } from '@/lib/format';
import type { SeoSearchDimension, SeoSearchNumbers, SeoSearchOverview, SeoSearchRow, SeoSearchView } from '@/types/seo';
import { LineChart } from '../line-chart';
import { readable } from '../shared';
import { DEVICES, nameOf } from './names';

type Filter = 'days' | 'dimension' | 'view' | 'query' | 'page_url' | 'country' | 'device' | 'ai';
type List = AdminList<SeoSearchRow, Filter>;

const RANGES = [
  { value: '7', label: 'Last 7 days' },
  { value: '28', label: 'Last 28 days' },
  { value: '90', label: 'Last 90 days' },
];
const DIMENSIONS: { value: SeoSearchDimension; label: string; head: string }[] = [
  { value: 'query', label: 'Search terms', head: 'Search term' },
  { value: 'page', label: 'Pages', head: 'Page' },
  { value: 'country', label: 'Countries', head: 'Country' },
  { value: 'device', label: 'Devices', head: 'Device' },
];
const VIEWS: { value: SeoSearchView; label: string }[] = [
  { value: 'winners', label: 'Winners: more clicks than before' },
  { value: 'losers', label: 'Losers: fewer clicks than before' },
  { value: 'chances', label: 'Close to page one (place 5 to 20)' },
];
const HINTS: Partial<Record<string, string>> = {
  chances: 'Google already finds these useful. A better title, a fuller description or a link from another page often brings them onto the first page.',
  losers: 'Open the page and compare it with the pages that are above it now. Sometimes the season is the only reason.',
};

/** The filter a click on a row sets, and the list that is interesting then. */
const DRILL = { query: { filter: 'query', next: 'page' }, page: { filter: 'page_url', next: 'query' }, country: { filter: 'country', next: 'query' }, device: { filter: 'device', next: 'query' } } as const;

export function Report() {
  const list = useAdminList<SeoSearchRow, unknown, Filter>('/seo/search/table', { filters: ['days', 'dimension', 'view', 'query', 'page_url', 'country', 'device', 'ai'], defaults: { days: '28', dimension: 'query' } });
  const { days, query, page_url, country, device, ai } = list.filters;
  const overview = useAdminData<SeoSearchOverview>('/seo/search', { days, query, page_url, country, device, ai });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Filters list={list} range={overview.data?.range} />
      <Loaded of={overview}>{(data) => <Development data={data} />}</Loaded>
      <Rows list={list} />
    </div>
  );
}

function Filters({ list, range }: { list: List; range?: SeoSearchOverview['range'] }) {
  const { filters, set } = list;
  const active = (['query', 'page', 'country', 'device'] as const).filter((dimension) => filters[DRILL[dimension].filter]);
  const isAi = filters.ai === '1';
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Select aria-label="Period" options={RANGES} value={filters.days} onChange={(e) => set({ days: e.target.value })} className="w-40" />
      <Select aria-label="Device" placeholder="All devices" options={Object.entries(DEVICES).map(([value, label]) => ({ value, label }))} value={filters.device} onChange={(e) => set({ device: e.target.value })} className="w-36" />
      <Button variant={isAi ? 'primary' : 'outline'} icon={<Sparkles size={16} />} aria-pressed={isAi} onClick={() => set({ ai: isAi ? '' : '1' })}>
        Only AI answers
      </Button>
      {active.filter((dimension) => dimension !== 'device').map((dimension) => {
        const { filter } = DRILL[dimension];
        const text = readable(nameOf(dimension, filters[filter]));
        return (
          <button key={dimension} type="button" onClick={() => set({ [filter]: '' })} aria-label={`Remove the filter ${text}`} className="flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-brand-100 px-3 text-[13px] font-semibold text-brand-800 hover:bg-brand-200">
            <span className="truncate">{text}</span> <X size={15} aria-hidden className="shrink-0" />
          </button>
        );
      })}
      {range && (
        <p className="text-[13px] text-ink-500 sm:ml-auto">
          {rangeText(range.current)}, compared with {rangeText(range.previous)}
        </p>
      )}
    </div>
  );
}

const place = (value: number) => value.toFixed(1);
const METRICS = [
  { key: 'clicks', label: 'Clicks', note: 'Visits from Google', format: number },
  { key: 'impressions', label: 'Impressions', note: 'Times a page of the shop was seen in the results', format: number },
  { key: 'ctr', label: 'Click rate', note: 'Clicks per 100 impressions', format: (value: number) => percent(value, 1) },
  { key: 'position', label: 'Average place', note: '1 is the top of the results', format: place },
] as const satisfies { key: keyof SeoSearchNumbers; label: string; note: string; format: (value: number) => string }[];
type Metric = (typeof METRICS)[number]['key'];

/** Four numbers that also choose what the chart shows. */
function Development({ data: { totals, days } }: { data: SeoSearchOverview }) {
  const [metric, setMetric] = useState<Metric>('clicks');
  const chosen = METRICS.find(({ key }) => key === metric)!;
  const lines: [string, string?] = metric === 'clicks' ? ['Clicks', 'Period before'] : [chosen.label];
  const valueOf = (day: SeoSearchOverview['days'][number]): (number | null)[] => {
    if (metric === 'clicks') return [day.clicks, day.clicks_before];
    if (metric === 'ctr') return [day.impressions ? (100 * day.clicks) / day.impressions : null];
    return [day[metric]];
  };
  return (
    <Card>
      <div role="group" aria-label="Number in the chart" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {METRICS.map(({ key, label, note, format }) => {
          const [now, before] = [totals.current[key], totals.previous[key]];
          const on = key === metric;
          return (
            <button key={key} type="button" aria-pressed={on} onClick={() => setMetric(key)} className={cn('rounded-xl border p-3.5 text-left transition-colors', on ? 'border-brand-500 bg-brand-50/60 ring-1 ring-brand-500' : 'border-line hover:border-brand-300')}>
              <span className="block text-sm font-medium text-ink-900">{label}</span>
              <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                <span className="text-2xl font-extrabold text-ink-950">{now === null ? '–' : format(now)}</span>
                {now !== null && !!before && <Difference now={now} before={before} metric={key} />}
              </span>
              <span className="mt-0.5 block text-xs text-ink-500">{note}</span>
            </button>
          );
        })}
      </div>
      {totals.current.impressions ? (
        <LineChart label={`${chosen.label} per day`} lines={lines} format={chosen.format} reversed={metric === 'position'} data={days.map((day) => ({ label: shortDate(day.date).split(',')[0]!, title: shortDate(day.date), values: valueOf(day) }))} className="mt-5 h-72" />
      ) : (
        <EmptyState compact icon={<Search />} title="No impressions in this period" text="Google has not shown the shop for this choice. A new website needs some weeks until numbers appear." />
      )}
    </Card>
  );
}

function Difference({ now, before, metric }: { now: number; before: number; metric: Metric }) {
  // A smaller place is a better one, and places and rates change by points, not by percent.
  const change = metric === 'position' ? before - now : metric === 'ctr' ? now - before : (100 * (now - before)) / before;
  const rounded = Math.round(change * 10) / 10;
  if (!rounded) return <span className="text-[13px] text-ink-500">same as before</span>;
  const text = metric === 'position' ? `${Math.abs(rounded)} ${rounded > 0 ? 'better' : 'worse'}` : `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)}${metric === 'ctr' ? ' points' : '%'}`;
  return <span className={cn('text-[13px] font-semibold', rounded > 0 ? 'text-mint' : 'text-rose')}>{text}</span>;
}

function Rows({ list }: { list: List }) {
  const { filters } = list;
  const dimension = (DIMENSIONS.find(({ value }) => value === filters.dimension) ?? DIMENSIONS[0]!).value;
  const { filter, next } = DRILL[dimension];
  const columns: AdminColumn<SeoSearchRow>[] = [
    {
      key: 'key',
      header: DIMENSIONS.find(({ value }) => value === dimension)!.head,
      phone: 'title',
      className: 'max-w-xl',
      cell: (row) => (
        <button type="button" onClick={() => list.set({ [filter]: row.key, dimension: next, view: '', q: '' })} className="text-left font-semibold break-all text-ink-900 hover:text-brand-700 hover:underline">
          {readable(nameOf(dimension, row.key))}
        </button>
      ),
    },
    { key: 'clicks', header: 'Clicks', align: 'right', cell: (row) => <span className="font-semibold text-ink-900">{number(row.clicks)}</span> },
    { key: 'change', header: 'Change', align: 'right', phone: 'aside', cell: ({ change, before }) => (!before ? <TonePill tone="blue">New</TonePill> : change ? <TonePill tone={change > 0 ? 'mint' : 'rose'}>{change > 0 ? `+${number(change)}` : number(change)}</TonePill> : <span className="text-ink-500">–</span>) },
    { key: 'impressions', header: 'Impressions', align: 'right', cell: (row) => number(row.impressions) },
    { key: 'ctr', header: 'Click rate', align: 'right', from: 'lg', cell: (row) => percent(row.ctr, 1) },
    { key: 'position', header: 'Average place', align: 'right', cell: ({ position, before }) => (position === null ? '–' : <span title={before?.position ? `Before: ${place(before.position)}` : undefined}>{place(position)}</span>) },
  ];
  return (
    <Card flush>
      <FilterTabs list={list} name="dimension" label="List of" tabs={DIMENSIONS.map(({ value, label }) => ({ value, label }))} />
      <FilterBar list={list} search={dimension === 'page' ? 'Search by address' : 'Search in this list'} filters={[{ name: 'view', label: 'Which rows', all: 'All, most clicks first', options: VIEWS }]}>
        <ExportButton name={`google-${dimension}`} path="/seo/search/table" query={{ ...list.query, format: 'csv' }} />
      </FilterBar>
      {HINTS[filters.view] && <p className="border-b border-line bg-soft px-4 py-2.5 text-[13px]">{HINTS[filters.view]}</p>}
      <DataTable caption="Results from Google" list={list} columns={columns} rowKey={(row) => row.key} empty={<EmptyState compact icon={<Search />} title="Nothing here" text="Google has no rows for this period." />} />
    </Card>
  );
}
