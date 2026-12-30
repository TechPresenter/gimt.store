'use client';

import { Lightbulb, Plus } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { number, percent } from '@/lib/format';
import type { SeoKeywordsAdded, SeoKeywordSuggestion } from '@/types/seo';
import { useCanEditSeo } from '../shared';
import { addedText } from './add-panel';
import { place } from './bands';

/** Words people already find the shop with, from Search Console. */
export function Suggestions({ onAdded }: { onAdded: () => void }) {
  const list = useAdminList<SeoKeywordSuggestion>('/seo/rankings/suggestions');
  const canEdit = useCanEditSeo();
  const toast = useToast();
  const [adding, setAdding] = useState<string | null>(null);

  async function follow(phrases: string[]) {
    const result = await adminApi.post<SeoKeywordsAdded>('/seo/rankings', { text: phrases.join('\n') });
    if (result.added || result.known) toast.success(addedText(result));
    if (result.refused[0]) toast.error(`“${result.refused[0].text}” was not added: ${result.refused[0].message}`);
    list.reload();
    onAdded();
  }
  async function followOne(phrase: string) {
    setAdding(phrase);
    try {
      await follow([phrase]);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setAdding(null);
    }
  }

  const columns: AdminColumn<SeoKeywordSuggestion>[] = [
    {
      key: 'phrase',
      header: 'Search word',
      phone: 'title',
      className: 'max-w-lg',
      cell: ({ phrase, is_near }) => (
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-semibold wrap-anywhere text-ink-950">{phrase}</span>
          {is_near && <TonePill tone="brand">Close to the top</TonePill>}
        </span>
      ),
    },
    { key: 'position', header: 'Place', align: 'right', cell: ({ position }) => <b className="font-semibold text-ink-950 tabular-nums">{place(position)}</b> },
    { key: 'impressions', header: 'Shown', align: 'right', cell: ({ impressions }) => number(impressions) },
    { key: 'clicks', header: 'Clicks', align: 'right', cell: ({ clicks }) => number(clicks) },
    { key: 'ctr', header: 'Click rate', align: 'right', from: 'lg', cell: ({ ctr }) => percent(ctr, 1) },
  ];
  if (canEdit) {
    columns.push({
      key: 'add',
      header: '',
      align: 'right',
      cell: ({ phrase }) => (
        <Button size="sm" variant="outline" icon={<Plus size={15} />} loading={adding === phrase} disabled={!!adding} aria-label={`Follow ${phrase}`} onClick={() => void followOne(phrase)}>
          Follow
        </Button>
      ),
    });
  }
  return (
    <Card flush className="rounded-panel!">
      <FilterBar list={list} search="Search in the suggestions" />
      <DataTable
        caption="Search words from Search Console that are not followed yet"
        list={list}
        columns={columns}
        rowKey={({ phrase }) => phrase}
        bulkActions={canEdit ? [{ label: 'Follow these words', icon: <Plus size={15} />, run: (rows) => follow(rows.map(({ phrase }) => phrase)) }] : undefined}
        empty={<EmptyState compact icon={<Lightbulb />} title="No suggestions at the moment" text="Google shows the shop for no other words, or you follow all of them already. New ones appear here by themselves." />}
      />
    </Card>
  );
}
