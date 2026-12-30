'use client';

import { SlideOverForm } from '@/components/admin/kit/slide-over';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { plural } from '@/lib/format';
import type { SeoRecord } from '@/types/seo';
import { readable, shown } from '../shared';
import { DESCRIPTION_MAX, descriptionWidth, TITLE_MAX, titleWidth, withStore } from '@/lib/text-width';
import { WidthMeter } from './width-meter';

type Row = Pick<SeoRecord, 'type' | 'key' | 'seo_title' | 'seo_description' | 'focus_keyword'>;

/** Titles, descriptions and keywords of several pages below each other, saved in one step. */
export function BulkPanel({ records, store, onClose, onSaved }: { records: SeoRecord[]; store: string; onClose: () => void; onSaved: (records: SeoRecord[]) => void }) {
  const form = useAdminForm({
    initial: { rows: records.map(({ type, key, seo_title, seo_description, focus_keyword }): Row => ({ type, key, seo_title, seo_description, focus_keyword })) },
    save: (values) => shown(adminApi.put<SeoRecord[]>('/seo/records', values)),
    savedMessage: `Texts of ${plural(records.length, 'page')} saved`,
    onSaved: (saved) => {
      onSaved(saved);
      onClose();
    },
  });
  const update = (at: number, change: Partial<Row>) => form.set('rows', form.values.rows.map((row, i) => (i === at ? { ...row, ...change } : row)));

  return (
    <SlideOverForm open onClose={onClose} form={form} wide title={`Edit ${plural(records.length, 'page')}`} description="Empty fields use the pattern, which you see in grey.">
      {records.map((record, i) => {
        const row = form.values.rows[i]!;
        const title = row.seo_title?.trim();
        return (
          <section key={`${record.type}:${record.key}`} aria-label={record.name} className="grid gap-3 rounded-xl border border-line p-4">
            <header>
              <h3 className="text-[15px]">{record.name}</h3>
              <p className="text-xs break-all text-ink-500">{readable(record.path)}</p>
            </header>
            <Field label="Title" error={form.errors[`rows.${i}.seo_title`]} aside={title && <WidthMeter width={titleWidth(record.type === 'route' ? title : withStore(title, store))} max={TITLE_MAX} short={0.4} />}>
              <Input value={row.seo_title ?? ''} maxLength={190} disabled={form.saving} placeholder={record.title_from === 'own' ? undefined : (record.title ?? undefined)} onChange={(e) => update(i, { seo_title: e.target.value })} />
            </Field>
            <Field label="Description" error={form.errors[`rows.${i}.seo_description`]} aside={row.seo_description && <WidthMeter width={descriptionWidth(row.seo_description)} max={DESCRIPTION_MAX} short={0.45} />}>
              <Textarea rows={2} value={row.seo_description ?? ''} maxLength={320} disabled={form.saving} placeholder={record.description_from === 'own' ? undefined : (record.description ?? undefined)} onChange={(e) => update(i, { seo_description: e.target.value })} />
            </Field>
            <Field label="Focus keyword" error={form.errors[`rows.${i}.focus_keyword`]}>
              <Input value={row.focus_keyword ?? ''} maxLength={100} disabled={form.saving} onChange={(e) => update(i, { focus_keyword: e.target.value })} />
            </Field>
          </section>
        );
      })}
    </SlideOverForm>
  );
}
