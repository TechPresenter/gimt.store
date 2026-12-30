'use client';

import { CircleCheck, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { ErrorState } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { MediaImage } from '@/components/ui/media-image';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useUnsavedWarning } from '@/lib/admin/use-unsaved-warning';
import { errorMessage } from '@/lib/api-client';
import { plural } from '@/lib/format';
import type { SeoImage } from '@/types/seo';
import { shown, useCanEditSeo } from '../shared';

const MAX = 200;
const keyOf = (image: SeoImage) => `${image.kind}-${image.id}`;

/** Texts are typed straight into the list and saved together. */
export function ImageList() {
  const list = useAdminList<SeoImage, { missing: number }>('/seo/images', { filters: ['state', 'kind'], defaults: { state: 'missing' }, perPage: 24 });
  const canEdit = useCanEditSeo();
  const toast = useToast();
  const [texts, setTexts] = useState<Record<string, { image: SeoImage; alt: string }>>({});
  const [saving, setSaving] = useState(false);
  const { rows, meta, error } = list;

  const changed = Object.values(texts).filter(({ image, alt }) => alt.trim() !== (image.alt ?? ''));
  useUnsavedWarning(changed.length > 0 && !saving);
  const write = (image: SeoImage, alt: string) => setTexts((current) => ({ ...current, [keyOf(image)]: { image, alt } }));
  const textOf = (image: SeoImage) => texts[keyOf(image)]?.alt ?? image.alt ?? '';
  const open = rows?.filter((image) => image.suggestion && !textOf(image)) ?? [];

  async function save() {
    setSaving(true);
    try {
      await shown(adminApi.put('/seo/images', { rows: changed.map(({ image: { kind, id }, alt }) => ({ kind, id, alt: alt.trim() })) }));
      toast.success(`${plural(changed.length, 'text')} saved`);
      setTexts({});
      list.reload();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Card flush>
        <FilterTabs
          list={list}
          name="state"
          label="Which pictures"
          tabs={[
            { value: 'missing', label: 'Without a text', count: meta?.missing },
            { value: 'done', label: 'With a text' },
            { value: '', label: 'All' },
          ]}
        />
        <FilterBar
          list={list}
          search="Search by product or text"
          filters={[
            {
              name: 'kind',
              label: 'Pictures of',
              all: 'All pictures',
              options: [
                { value: 'product', label: 'Products' },
                { value: 'media', label: 'Media library' },
              ],
            },
          ]}
        >
          {canEdit && open.length > 0 && (
            <Button variant="outline" icon={<Sparkles size={16} />} onClick={() => setTexts((current) => ({ ...current, ...Object.fromEntries(open.map((image) => [keyOf(image), { image, alt: image.suggestion ?? '' }])) }))}>
              Fill {open.length} from the names
            </Button>
          )}
        </FilterBar>
        {error ? (
          <ErrorState compact message={errorMessage(error)} onRetry={list.reload} />
        ) : !rows ? (
          <ul className="grid gap-3 p-4 lg:grid-cols-2">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <Skeleton className="h-24" />
              </li>
            ))}
          </ul>
        ) : rows.length ? (
          <ul aria-busy={list.loading} className="grid gap-3 p-4 lg:grid-cols-2">
            {rows.map((image) => (
              <li key={keyOf(image)} className="flex gap-3.5 rounded-xl border border-line p-3">
                <span className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-soft">
                  <MediaImage src={image.path} alt="" fill sizes="80px" className="object-contain" />
                </span>
                <div className="grid min-w-0 flex-1 content-start gap-2">
                  <Link href={image.edit_url} className="truncate text-sm font-semibold text-ink-900 hover:text-brand-700 hover:underline">
                    {image.name}
                  </Link>
                  <Input aria-label={`Text for the picture of ${image.name}`} maxLength={200} value={textOf(image)} disabled={!canEdit || saving} placeholder={image.suggestion ? `For example: ${image.suggestion}` : 'What can be seen?'} onChange={(e) => write(image, e.target.value)} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact icon={<CircleCheck />} title={list.activeCount ? 'No picture matches' : 'Every picture has a text'} text={list.activeCount ? 'Try another word or filter.' : 'New pictures without a text will appear here.'} />
        )}
        {meta && meta.total_pages > 1 && (
          <div className="border-t border-line p-4">
            <Pagination page={list.page} totalPages={meta.total_pages} onPage={list.setPage} />
          </div>
        )}
      </Card>
      {changed.length > 0 && (
        <div className="sticky bottom-0 z-20 -mx-4 mt-4 flex flex-wrap items-center gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:-mx-5 lg:px-5">
          <p role="status" className="text-[13px]">
            {changed.length > MAX ? `Save at most ${MAX} texts at a time.` : `${plural(changed.length, 'text')} not saved`}
          </p>
          <div className="ml-auto flex gap-3">
            <Button variant="outline" disabled={saving} onClick={() => setTexts({})}>
              Discard
            </Button>
            <Button loading={saving} disabled={changed.length > MAX} onClick={() => void save()}>
              Save texts
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
