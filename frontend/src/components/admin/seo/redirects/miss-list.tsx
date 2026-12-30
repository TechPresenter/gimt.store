'use client';

import { CircleCheck, CornerDownRight, Eye, EyeOff, Trash2 } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { usePanel } from '@/components/admin/kit/slide-over';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { number } from '@/lib/format';
import type { SeoMiss } from '@/types/seo';
import { useDelete } from '../../catalog/record';
import { RowMenu } from '../../catalog/row-menu';
import { readable, ShopLink, useCanEditSeo } from '../shared';
import { RedirectPanel, type RedirectDraft } from './redirect-panel';

export function MissList() {
  const list = useAdminList<SeoMiss>('/seo/misses', { filters: ['state'], defaults: { sort: 'hits' } });
  const canEdit = useCanEditSeo();
  const toast = useToast();
  const remove = useDelete();
  const panel = usePanel<RedirectDraft>();

  async function ignore(row: SeoMiss, isIgnored: boolean) {
    try {
      await adminApi.patch(`/seo/misses/${row.id}`, { is_ignored: isIgnored });
      toast.success(isIgnored ? 'Ignored. You find it in the second list.' : 'Back in the list');
      list.reload();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  async function onDelete(row: SeoMiss) {
    if (await remove(`/seo/misses/${row.id}`, 'entry', row.path, 'The counter starts again if somebody opens this address.')) list.reload();
  }

  const columns: AdminColumn<SeoMiss>[] = [
    {
      key: 'path',
      header: 'Address',
      sort: 'path',
      phone: 'title',
      cell: (row) => (
        <>
          <span className="block font-semibold break-all text-ink-900">{readable(row.path)}</span>
          {row.referrer && <span className="mt-0.5 block text-xs break-all text-ink-500">Link on {readable(row.referrer)}</span>}
        </>
      ),
    },
    { key: 'hits', header: 'Opened', align: 'right', sort: 'hits', phone: 'aside', cell: (row) => <span className="font-semibold text-ink-900">{number(row.hits)}×</span> },
    { key: 'last', header: 'Last time', sort: 'newest', from: 'lg', cell: (row) => <span className="whitespace-nowrap">{timeAgo(row.last_seen_at)}</span> },
    { key: 'suggestion', header: 'Probably meant', cell: ({ suggestion }) => (suggestion ? <ShopLink path={suggestion.path} /> : <span className="text-ink-500">No similar page</span>) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        canEdit && (
          <span className="flex items-center justify-end gap-1.5">
            {!row.is_ignored && (
              <Button size="sm" variant="outline" icon={<CornerDownRight size={15} />} onClick={() => panel.show({ from_path: row.path, to_path: row.suggestion?.path ?? '', code: 301 })}>
                Redirect
              </Button>
            )}
            <RowMenu
              name={row.path}
              items={[
                row.is_ignored ? { label: 'Watch again', icon: <Eye size={16} />, onSelect: () => void ignore(row, false) } : { label: 'Ignore', icon: <EyeOff size={16} />, onSelect: () => void ignore(row, true) },
                { label: 'Remove from the list', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
              ]}
            />
          </span>
        ),
    },
  ];

  return (
    <>
      <Card flush>
        <FilterTabs
          list={list}
          name="state"
          label="Which addresses"
          tabs={[
            { value: '', label: 'To look at' },
            { value: 'ignored', label: 'Ignored' },
          ]}
        />
        <FilterBar list={list} search="Search by address" />
        <DataTable
          caption="Addresses without a page"
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          empty={<EmptyState compact icon={<CircleCheck />} title={list.filters.state ? 'Nothing is ignored' : 'Nobody met a dead end'} text={list.filters.state ? 'Addresses that you ignore appear here.' : 'When a visitor opens an address that does not exist, it appears here with a suggestion.'} />}
        />
      </Card>
      <RedirectPanel key={panel.key} open={panel.open} onClose={panel.close} redirect={panel.item} onSaved={list.reload} />
    </>
  );
}
