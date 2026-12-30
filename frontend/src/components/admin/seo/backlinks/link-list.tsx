'use client';

import { CornerDownRight, ExternalLink, Globe, RefreshCw, Trash2, Waypoints } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn, type BulkAction } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Spinner } from '@/components/ui/spinner';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { date, plural } from '@/lib/format';
import type { SeoBacklink, SeoBacklinks, SeoLinkCount } from '@/types/seo';
import { useDelete } from '../../catalog/record';
import { RowMenu } from '../../catalog/row-menu';
import { readable, ShopLink, useCanEditSeo } from '../shared';
import { ChooseTarget, MissingAction, useQuickRedirect } from './missing';
import { BASE, KINDS, SOURCES, STATES } from './names';

type Filter = 'state' | 'kind' | 'source' | 'domain' | 'target';

const options = (names: Record<string, string>) => Object.entries(names).map(([value, label]) => ({ value, label }));

/** The most frequent ones, and the one that was chosen elsewhere. */
function frequent(rows: SeoLinkCount[], chosen: string) {
  const names = rows.map(({ name }) => name);
  return (chosen && !names.includes(chosen) ? [chosen, ...names] : names).map((value) => ({ value, label: readable(value) }));
}

/** The part of an address after the name of the website. */
const pathOf = (url: string) => readable(url.replace(/^https?:\/\/[^/]+/, '') || '/');

export function LinkList({ overview, onChange }: { overview: SeoBacklinks; onChange: () => void }) {
  const list = useAdminList<SeoBacklink, unknown, Filter>('/seo/backlinks', { filters: ['state', 'kind', 'source', 'domain', 'target'], defaults: { sort: 'newest' } });
  const canEdit = useCanEditSeo();
  const canCheck = canEdit && overview.is_checking;
  const toast = useToast();
  const confirm = useConfirm();
  const remove = useDelete();
  const quick = useQuickRedirect(onChange);
  const [checking, setChecking] = useState<number | null>(null);
  const refresh = () => {
    list.reload();
    onChange();
  };

  async function check(row: SeoBacklink) {
    setChecking(row.id);
    try {
      const { state, message } = await adminApi.post<SeoBacklink>(`/seo/backlinks/${row.id}/check`);
      const text = `${row.domain}: ${STATES[state].label.toLowerCase()}`;
      if (state === 'live') toast.success(text);
      else toast.error(message ? `${text}. ${message}` : text);
      refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setChecking(null);
    }
  }
  async function onDelete(row: SeoBacklink) {
    if (await remove(`/seo/backlinks/${row.id}`, 'link', row.domain, 'It leaves this list, and no import brings it back; you can only enter it again by hand. The other website is not changed.')) refresh();
  }
  const bulk = async (rows: SeoBacklink[], action: 'check' | 'delete') => {
    const { changed } = await adminApi.post<{ changed: number }>('/seo/backlinks/bulk', { ids: rows.map(({ id }) => id), action });
    toast.success(action === 'delete' ? `${plural(changed, 'link')} deleted` : `${plural(changed, 'link')} will be checked one after the other within the next minutes`);
    refresh();
  };
  const bulkActions: BulkAction<SeoBacklink>[] = [
    ...(canCheck ? [{ label: 'Check again', icon: <RefreshCw size={15} />, run: (rows: SeoBacklink[]) => bulk(rows, 'check') }] : []),
    {
      label: 'Delete',
      icon: <Trash2 size={15} />,
      danger: true,
      run: (rows) => confirm({ title: `Delete ${plural(rows.length, 'link')}?`, text: 'They leave this list, and no import brings them back. The other websites are not changed.', confirmLabel: `Delete ${plural(rows.length, 'link')}`, danger: true, run: () => bulk(rows, 'delete') }),
    },
  ];

  const columns: AdminColumn<SeoBacklink>[] = [
    {
      key: 'url',
      header: 'Page with the link',
      sort: 'website',
      phone: 'title',
      cell: (row) => (
        <a href={row.url} target="_blank" rel="noreferrer" title={row.url} className="group block max-w-80 md:min-w-50">
          <span className="font-semibold wrap-anywhere text-ink-950 group-hover:text-brand-700">
            {row.domain} <ExternalLink size={13} aria-hidden className="inline align-[-1px] text-ink-500" />
          </span>
          <span className="mt-0.5 line-clamp-2 text-xs wrap-anywhere text-ink-500">{pathOf(row.url)}</span>
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ),
    },
    {
      key: 'target',
      header: 'Leads to',
      sort: 'page',
      cell: (row) => (
        <div className="grid max-w-96 md:min-w-44 gap-1.5">
          {row.target === null ? (
            <span className="text-ink-500">Known after the first check</span>
          ) : row.is_missing ? (
            <>
              <span className="font-medium break-all text-ink-950">{readable(row.target)}</span>
              {!quick.made[row.target] && <span className="text-[13px] font-medium text-rose-ink">This page no longer exists.</span>}
              <MissingAction link={row} quick={quick} />
            </>
          ) : (
            <ShopLink path={row.target} />
          )}
          {row.anchor && <span className="text-xs break-words text-ink-600">Words: “{row.anchor}”</span>}
        </div>
      ),
    },
    {
      key: 'state',
      header: 'State',
      sort: 'lost',
      cell: (row) =>
        checking === row.id ? (
          <span role="status" className="flex items-center gap-2 text-[13px] whitespace-nowrap text-ink-600">
            <Spinner /> Opening the page …
          </span>
        ) : (
          <span className="block max-w-52">
            <TonePill tone={STATES[row.state].tone}>{STATES[row.state].label}</TonePill>
            {row.kind && <span className="mt-1 block text-xs text-ink-600 2xl:hidden">{KINDS[row.kind]}</span>}
            {row.lost_at && <span className="mt-1 block text-xs text-ink-600">since {date(row.lost_at)}</span>}
            {row.message && <span className="mt-1 block text-xs text-ink-600">{row.message}</span>}
          </span>
        ),
    },
    { key: 'kind', header: 'Kind', from: '2xl', phone: 'hide', cell: ({ kind }) => (kind ? KINDS[kind] : <span className="text-ink-500">–</span>) },
    {
      key: 'first',
      header: 'First seen',
      sort: 'newest',
      from: 'xl',
      cell: (row) => (
        <>
          <span className="block whitespace-nowrap">{date(row.first_seen_at)}</span>
          <span className="mt-0.5 block text-xs whitespace-nowrap text-ink-500">{SOURCES[row.source]}</span>
        </>
      ),
    },
    {
      key: 'checked',
      header: 'Last check',
      sort: 'checked',
      from: 'xl',
      cell: (row) => (
        <>
          <span className="block whitespace-nowrap">{row.checked_at ? timeAgo(row.checked_at) : 'Not yet'}</span>
          <span className="mt-0.5 block text-xs whitespace-nowrap text-ink-500">last seen {date(row.last_seen_at)}</span>
        </>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      phone: 'aside',
      cell: (row) => (
        <RowMenu
          name={row.domain}
          items={[
            canCheck && { label: 'Check now', icon: <RefreshCw size={16} />, onSelect: () => void check(row) },
            { label: 'Only this website', icon: <Globe size={16} />, onSelect: () => list.set({ domain: row.domain }) },
            row.target !== null && { label: 'Only this page of the shop', icon: <CornerDownRight size={16} />, onSelect: () => list.set({ target: row.target }) },
            canEdit && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
          ]}
        />
      ),
    },
  ];

  return (
    <Card flush>
      <FilterTabs
        list={list}
        name="state"
        label="State of the links"
        tabs={[
          { value: '', label: 'All', count: overview.links + overview.lost },
          { value: 'live', label: STATES.live.label, count: overview.live },
          { value: 'waiting', label: STATES.waiting.label, count: overview.waiting },
          { value: 'unreachable', label: STATES.unreachable.label, count: overview.unreachable },
          { value: 'lost', label: STATES.lost.label, count: overview.lost },
          { value: 'missing', label: 'Page is missing', count: overview.missing },
        ]}
      />
      <FilterBar
        list={list}
        search="Search by address or words"
        filters={[
          { name: 'domain', label: 'Website', all: 'All websites', options: frequent(overview.top_websites, list.filters.domain) },
          { name: 'target', label: 'Page of the shop', all: 'All pages', options: frequent(overview.pages, list.filters.target) },
          { name: 'kind', label: 'Kind', all: 'All kinds', options: options(KINDS) },
          { name: 'source', label: 'Where it was found', all: 'All sources', options: options(SOURCES) },
        ]}
      >
        <ExportButton name="backlinks" path="/seo/backlinks" query={{ ...list.query, format: 'csv' }} />
      </FilterBar>
      <DataTable
        caption="Links on other websites"
        list={list}
        columns={columns}
        rowKey={(row) => row.id}
        rowClass={(row) => row.is_missing && !quick.made[row.target ?? ''] && 'bg-rose-soft/35'}
        bulkActions={canEdit ? bulkActions : undefined}
        empty={
          <EmptyState
            compact
            icon={<Waypoints />}
            title="No links are known yet"
            text="Links that you import, that Bing reports or that bring visitors appear here."
            action={canEdit && <Button href={`${BASE}/add`}>Bring links in</Button>}
          />
        }
      />
      <ChooseTarget quick={quick} onSaved={refresh} />
    </Card>
  );
}
