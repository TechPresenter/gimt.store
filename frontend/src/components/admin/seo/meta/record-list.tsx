'use client';

import { Eye, EyeOff, PencilLine, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn, type BulkAction } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Card } from '@/components/ui/card';
import { adminApi } from '@/lib/admin/api';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { number, plural } from '@/lib/format';
import type { SeoRecord, SeoRecordInput, SeoRecordType, SeoTextSource } from '@/types/seo';
import { RecordName } from '../../catalog/record';
import { readable, shown, useCanEditSeo } from '../shared';
import { BulkPanel } from './bulk-panel';
import { MetaPanel } from './record-panel';
import { DESCRIPTION_MAX, TITLE_MAX } from '@/lib/text-width';

export const TYPES: Record<SeoRecordType, string> = {
  product: 'Products',
  category: 'Categories',
  collection: 'Collections',
  exam: 'Exams',
  class: 'Classes',
  course: 'Courses',
  brand: 'Brands',
  publisher: 'Publishers',
  author: 'Authors',
  page: 'Information pages',
  post: 'Blog articles',
  route: 'Shop pages',
};
const STATES = [
  { value: 'own', label: 'With an own title' },
  { value: 'pattern', label: 'With the title of the pattern' },
  { value: 'no_keyword', label: 'Without a focus keyword' },
  { value: 'hidden', label: 'Hidden from search engines' },
  { value: 'override', label: 'Overruled by a special address' },
];
const SOURCE: Record<SeoTextSource, string> = { override: 'Special address', own: 'Own text', pattern: 'Pattern', page: 'Text of the page' };

const recordKey = ({ type, key }: Pick<SeoRecord, 'type' | 'key'>) => `${type}:${key}`;

export function RecordList() {
  const list = useAdminList<SeoRecord, { store: string; counts: Partial<Record<SeoRecordType, number>> }>('/seo/records', { filters: ['type', 'state'], defaults: { sort: 'page' }, perPage: 25 });
  const canEdit = useCanEditSeo();
  const confirm = useConfirm();
  const toast = useToast();
  const panel = usePanel<SeoRecord>();
  const [bulk, setBulk] = useState<SeoRecord[] | null>(null);
  const store = list.meta?.store ?? '';

  const replace = (changed: SeoRecord[]) => {
    const byKey = new Map(changed.map((record) => [recordKey(record), record]));
    list.setRows((rows) => rows.map((row) => byKey.get(recordKey(row)) ?? row));
  };
  async function change(rows: SeoRecord[], values: Omit<SeoRecordInput, 'type' | 'key'>, message: string) {
    replace(await shown(adminApi.put<SeoRecord[]>('/seo/records', { rows: rows.map(({ type, key }) => ({ type, key, ...values })) })));
    toast.success(message);
  }

  const actions: BulkAction<SeoRecord>[] = [
    {
      label: 'Edit texts together',
      icon: <PencilLine size={16} />,
      run: async (rows) => {
        setBulk(rows);
        return false;
      },
    },
    {
      label: 'Use the pattern',
      icon: <RotateCcw size={16} />,
      run: async (rows) => {
        const text = 'The own titles and descriptions are deleted, and the pages show the texts of their pattern.';
        return (await confirm({ title: `Remove the own texts of ${plural(rows.length, 'page')}?`, text, confirmLabel: 'Remove own texts', danger: true })) && (await change(rows, { seo_title: null, seo_description: null }, 'Own texts removed'), true);
      },
    },
    {
      label: 'Hide from search',
      icon: <EyeOff size={16} />,
      run: async (rows) => {
        const text = 'Google takes them out of its results after its next visit. Customers can still open them.';
        return (await confirm({ title: `Hide ${plural(rows.length, 'page')} from search engines?`, text, confirmLabel: 'Hide from search', danger: true })) && (await change(rows, { noindex: true }, `${plural(rows.length, 'page')} hidden`), true);
      },
    },
    { label: 'Show in search', icon: <Eye size={16} />, run: (rows) => change(rows, { noindex: false }, `${plural(rows.length, 'page')} open to search engines`) },
  ];

  const columns: AdminColumn<SeoRecord>[] = [
    { key: 'page', header: 'Page', sort: 'name', phone: 'title', className: 'w-[28%]', cell: (row) => <RecordName title={row.name} sub={readable(row.path)} onOpen={() => panel.show(row)} /> },
    { key: 'title', header: 'Title in Google', className: 'w-[30%]', cell: (row) => <Text text={row.title} source={row.title_from} tooLong={row.title_px > TITLE_MAX} missing="Not read yet: run a site audit" /> },
    { key: 'description', header: 'Description', from: 'xl', className: 'w-[30%]', cell: (row) => <Text text={row.description} source={row.description_from} tooLong={row.description_px > DESCRIPTION_MAX} missing="None" /> },
    { key: 'keyword', header: 'Focus keyword', from: '2xl', cell: (row) => row.focus_keyword ?? <span className="text-ink-500">–</span> },
    { key: 'state', header: 'Search engines', phone: 'aside', cell: (row) => (row.is_hidden ? <TonePill tone="rose">Hidden</TonePill> : <TonePill tone="mint">Open</TonePill>) },
  ];
  const types = (Object.keys(TYPES) as SeoRecordType[]).filter((type) => list.meta?.counts[type]).map((type) => ({ value: type, label: `${TYPES[type]} (${number(list.meta?.counts[type] ?? 0)})` }));

  return (
    <>
      <Card flush>
        <FilterBar
          list={list}
          search="Search by name, address or text"
          filters={[
            { name: 'type', label: 'Kind of page', all: 'All kinds of pages', options: types },
            { name: 'state', label: 'State', all: 'All states', options: STATES },
          ]}
        />
        <DataTable caption="Pages with their search texts" list={list} columns={columns} rowKey={recordKey} bulkActions={canEdit ? actions : undefined} />
      </Card>
      <MetaPanel key={panel.key} open={panel.open} onClose={panel.close} record={panel.item} store={store} onSaved={(record) => replace([record])} />
      {bulk && <BulkPanel records={bulk} store={store} onClose={() => setBulk(null)} onSaved={replace} />}
    </>
  );
}

const Text = ({ text, source, tooLong, missing }: { text: string | null; source: SeoTextSource; tooLong: boolean; missing: string }) => (
  <span className="block">
    <span className={cn('line-clamp-2 break-words', !text && 'text-ink-500')}>{text ?? missing}</span>
    <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-ink-500">
      <span className={cn(source === 'own' && 'font-semibold text-brand-700')}>{SOURCE[source]}</span>
      {tooLong && <span className="font-semibold text-rose">too long</span>}
    </span>
  </span>
);
