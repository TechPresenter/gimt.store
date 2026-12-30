'use client';

import { Plus, Tag, Target, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { usePanel } from '@/components/admin/kit/slide-over';
import { Sparkline } from '@/components/admin/kit/sparkline';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { shortDate } from '@/lib/admin/dates';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { number, plural } from '@/lib/format';
import type { SeoKeyword, SeoRankings } from '@/types/seo';
import { readable, useCanEditSeo } from '../shared';
import { place } from './bands';
import { Moved } from './moved';
import { TagPanel } from './tag-panel';
import { WordPanel } from './word-panel';

/** For a small line that goes up when the place gets better. Days on which the word was not shown count as its worst place. */
function lineOf(history: SeoKeyword['history']): number[] {
  const known = history.filter((day) => day !== null);
  if (known.length < 2) return [];
  const worst = Math.max(...known);
  return history.map((day) => -(day ?? worst));
}

const WARNINGS = {
  other_page: 'Google shows another page than the one you want',
  page_changed: 'Google shows another page than a week ago',
} as const;

const columns = (open: (word: SeoKeyword) => void): AdminColumn<SeoKeyword>[] => [
  {
    key: 'phrase',
    header: 'Search word',
    sort: 'phrase',
    phone: 'title',
    className: 'max-w-md',
    cell: (word) => (
      <span className="block">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <button type="button" onClick={() => open(word)} className="text-left font-semibold wrap-anywhere text-ink-950 hover:text-brand-700 hover:underline">
            {word.phrase}
          </button>
          {word.tag && <span className="rounded-md bg-tile-7 px-1.5 py-0.5 text-xs leading-4 font-medium text-ink-600">{word.tag}</span>}
        </span>
        <span className="mt-0.5 flex items-start gap-1.5 text-xs leading-4 text-ink-500">
          {word.warning && <TriangleAlert size={14} aria-hidden className="mt-px shrink-0 text-orange-ink" />}
          <span className="line-clamp-2 wrap-anywhere">
            {word.warning && <span className="font-semibold text-orange-ink">{WARNINGS[word.warning]}: </span>}
            {word.page ? readable(word.page) : word.is_waiting ? 'The first numbers arrive after the next fetch' : 'Google did not show the shop in these seven days'}
          </span>
        </span>
      </span>
    ),
  },
  {
    key: 'position',
    header: 'Place',
    align: 'right',
    sort: 'position',
    phone: 'aside',
    cell: ({ position, is_waiting }) => (position === null ? <TonePill tone={is_waiting ? 'blue' : 'gray'}>{is_waiting ? 'Waiting' : 'Not shown'}</TonePill> : <b className="text-[15px] font-semibold text-ink-950 tabular-nums">{place(position)}</b>),
  },
  { key: 'change', header: '7 days', align: 'right', sort: 'change', cell: ({ change_7d }) => (change_7d === null ? <span className="text-ink-500">–</span> : <Moved places={change_7d} />) },
  {
    key: 'history',
    header: 'Last 30 days',
    phone: 'hide',
    from: 'xl',
    cell: ({ history }) => {
      const line = lineOf(history);
      return line.length ? <Sparkline values={line} color="var(--chart-1)" className="h-8 w-24" /> : <span className="text-ink-500">–</span>;
    },
  },
  { key: 'best', header: 'Best', align: 'right', from: 'lg', cell: ({ best }) => (best ? <span title={shortDate(best.day)}>{place(best.position)}</span> : <span className="text-ink-500">–</span>) },
  { key: 'clicks', header: 'Clicks', align: 'right', sort: 'clicks', cell: ({ clicks }) => number(clicks) },
  { key: 'impressions', header: 'Shown', align: 'right', sort: 'impressions', cell: ({ impressions }) => number(impressions) },
];

const HINTS: Record<string, ReactNode> = {
  near: 'These words stand on places 4 to 20. Use the word in the title and in the first lines of the page, and link to the page from others.',
  warning: 'Decide which page should be found, and enter it at the word. Then use the word there, and link to this page from the other one.',
  not_found: 'Google shows the shop for these words on none of the first pages. Is there a page that answers exactly this search?',
};

interface WordListProps {
  overview: SeoRankings;
  /** Words were changed or removed. */
  onChange: () => void;
  onAdd: () => void;
}

export function WordList({ overview, onChange, onAdd }: WordListProps) {
  const { totals, words, tags, until } = overview;
  const list = useAdminList<SeoKeyword, unknown, 'state' | 'tag'>('/seo/rankings', { filters: ['state', 'tag'], defaults: { sort: 'position' } });
  const canEdit = useCanEditSeo();
  const toast = useToast();
  const confirm = useConfirm();
  const panel = usePanel<SeoKeyword>();
  const tagging = usePanel<SeoKeyword[]>();

  // Links from other pages ask for a part of the list, which stands below the numbers and the chart.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (['state', 'tag', 'q'].some((name) => new URLSearchParams(location.search).has(name))) box.current?.scrollIntoView({ block: 'start' });
  }, []);

  const refresh = () => {
    list.reload();
    onChange();
  };
  const remove = (rows: SeoKeyword[]) =>
    confirm({
      title: rows.length === 1 ? `Stop following “${rows[0]!.phrase}”?` : `Stop following ${plural(rows.length, 'word')}?`,
      text: 'The places collected so far are deleted. If you add the word again later, Google can fill in up to 16 months.',
      confirmLabel: 'Stop following',
      danger: true,
      run: async () => {
        await (rows.length === 1 ? adminApi.del(`/seo/rankings/${rows[0]!.id}`) : adminApi.post('/seo/rankings/bulk', { ids: rows.map(({ id }) => id), action: 'delete' }));
        toast.success(rows.length === 1 ? 'The word is no longer followed' : `${plural(rows.length, 'word')} no longer followed`);
        panel.close();
        refresh();
      },
    });

  return (
    <div ref={box} className="scroll-mt-20">
      <Card flush className="rounded-panel!">
        <FilterTabs
          list={list}
          name="state"
          label="Which words"
          tabs={[
            { value: '', label: 'All', count: words },
            { value: 'top3', label: 'Places 1–3', count: totals.top3 },
            { value: 'top10', label: 'Places 1–10', count: totals.top10 },
            { value: 'near', label: 'Close to the top' },
            { value: 'better', label: 'Moved up' },
            { value: 'worse', label: 'Moved down' },
            { value: 'warning', label: 'Other page' },
            { value: 'not_found', label: 'Not shown', count: totals.not_found },
          ]}
        />
        <FilterBar list={list} search="Search by word or page" filters={tags.length ? [{ name: 'tag', label: 'Tag', all: 'All tags', options: tags.map(({ tag, words: count }) => ({ value: tag, label: `${tag} (${count})` })) }] : []}>
          <ExportButton name="rankings" path={list.path} query={{ ...list.query, format: 'csv' }} />
        </FilterBar>
        {HINTS[list.filters.state] && <p className="border-b border-line bg-soft px-4 py-2.5 text-[13px] text-ink-900">{HINTS[list.filters.state]}</p>}
        <DataTable
          caption="Followed search words. Place and page are those of the last seven days, clicks and how often they were shown those of the last 28."
          list={list}
          columns={columns(panel.show)}
          rowKey={(word) => word.id}
          bulkActions={
            canEdit
              ? [
                  {
                    label: 'Set tag',
                    icon: <Tag size={15} />,
                    run: (rows) => {
                      tagging.show(rows);
                      return Promise.resolve(false);
                    },
                  },
                  { label: 'Stop following', icon: <Trash2 size={15} />, danger: true, run: (rows) => remove(rows) },
                ]
              : undefined
          }
          empty={
            <EmptyState
              compact
              icon={<Target />}
              title="No words are followed yet"
              text="Add the words people should find the shop with. Every day you see on which place Google shows it."
              action={
                canEdit && (
                  <Button icon={<Plus size={17} />} onClick={onAdd}>
                    Add words
                  </Button>
                )
              }
            />
          }
        />
      </Card>
      {panel.item && (
        <WordPanel
          key={panel.key}
          open={panel.open}
          onClose={panel.close}
          word={panel.item}
          until={until}
          tags={tags}
          onSaved={() => {
            panel.close();
            refresh();
          }}
          onRemove={() => void remove([panel.item!])}
        />
      )}
      {tagging.item && <TagPanel key={`tag-${tagging.key}`} open={tagging.open} onClose={tagging.close} words={tagging.item} tags={tags} onSaved={refresh} />}
    </div>
  );
}
