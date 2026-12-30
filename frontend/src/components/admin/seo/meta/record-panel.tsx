'use client';

import { ExternalLink, Pencil } from 'lucide-react';
import { FormField, SwitchField, TextareaField, TextField } from '@/components/admin/kit/form';
import { ImagePicker } from '@/components/admin/kit/image-picker';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { SeoRecord, SeoRecordDetail } from '@/types/seo';
import { RecordPanel } from '../../catalog/record-panel';
import { shown } from '../shared';
import { KeywordChecks } from './keyword-checks';
import { Previews } from './previews';
import { DESCRIPTION_MAX, descriptionWidth, TITLE_MAX, titleWidth, withStore } from '@/lib/text-width';
import { WidthMeter } from './width-meter';

interface PanelProps {
  open: boolean;
  onClose: () => void;
  record: SeoRecord | null;
  store: string;
  onSaved: (record: SeoRecord) => void;
}

export function MetaPanel(props: PanelProps) {
  const { open, onClose, record } = props;
  const detail = useAdminData<SeoRecordDetail>(record && open ? '/seo/record' : null, record ? { type: record.type, key: record.key } : undefined);
  if (detail.data) return <MetaForm {...props} record={detail.data} />;
  return (
    <SlideOver open={open} onClose={onClose} wide title={record?.name ?? 'Page'}>
      <Loaded of={detail}>{() => null}</Loaded>
    </SlideOver>
  );
}

function MetaForm({ open, onClose, record, store, onSaved }: Omit<PanelProps, 'record'> & { record: SeoRecordDetail }) {
  const { type, key, name, path, inherited, edit_url, override_id } = record;
  const isRoute = type === 'route';
  const form = useAdminForm({
    initial: { seo_title: record.seo_title, seo_description: record.seo_description, focus_keyword: record.focus_keyword, og_image: record.og_image, noindex: record.noindex },
    save: (values) => shown(adminApi.put<SeoRecordDetail>('/seo/record', { type, key, ...values })),
    savedMessage: 'Saved. The shop shows it now.',
    onSaved: (saved) => {
      onSaved(saved);
      onClose();
    },
  });
  const { values } = form;
  const own = values.seo_title?.trim() ?? '';
  // Texts of the shop's fixed pages are printed exactly as written.
  const title = own ? (isRoute ? own : withStore(own, store)) : inherited.title;
  const description = values.seo_description?.trim() || inherited.description;

  return (
    <RecordPanel resource="seo" open={open} onClose={onClose} form={form} wide title={name} description={path}>
      {override_id !== null && !isRoute && (
        <Alert tone="warning">This page has an entry under “Special addresses”. It wins over the texts here, so change or delete it there.</Alert>
      )}
      <Previews store={store} path={path} title={title} description={description} image={values.og_image ?? inherited.image} />
      <TextField
        form={form}
        name="seo_title"
        label="Title"
        maxLength={190}
        placeholder={inherited.title ?? undefined}
        aside={<WidthMeter width={titleWidth(title ?? '')} max={TITLE_MAX} short={0.4} />}
        hint={isRoute ? 'Leave empty to keep the title of the page. Write the shop name yourself if it should appear.' : `Leave empty to use the pattern. “${store}” is added at the end when it fits.`}
      />
      <TextareaField
        form={form}
        name="seo_description"
        label="Description"
        rows={3}
        maxLength={320}
        placeholder={inherited.description ?? undefined}
        aside={<WidthMeter width={descriptionWidth(description ?? '')} max={DESCRIPTION_MAX} short={0.45} />}
        hint="One or two sentences that say what the page offers and why to open it. Google often shows it, but may pick other words from the page."
      />
      <TextField form={form} name="focus_keyword" label="Focus keyword" maxLength={100} placeholder="ncert class 10 science book" />
      <KeywordChecks keyword={values.focus_keyword ?? ''} path={path} title={title ?? ''} description={description ?? ''} text={record.text} />
      <FormField form={form} name="og_image" label="Picture for sharing" hint={inherited.image ? 'Leave empty to use the picture of the record. 1200 × 630 fits best.' : 'Shown when somebody shares the page on WhatsApp or Facebook. 1200 × 630 fits best.'}>
        {(f) => <ImagePicker {...f} folder="misc" aspect="aspect-[1200/630]" className="max-w-80" />}
      </FormField>
      <SwitchField form={form} name="noindex" label="Hide from search engines" hint="Google takes the page out of its results after its next visit. Customers can still open it." />
      <div className="flex flex-wrap gap-2.5 border-t border-line pt-4">
        <Button variant="outline" size="sm" icon={<ExternalLink size={15} />} href={path} target="_blank">
          View in the shop
        </Button>
        {edit_url && (
          <Button variant="outline" size="sm" icon={<Pencil size={15} />} href={edit_url}>
            Edit the page itself
          </Button>
        )}
      </div>
    </RecordPanel>
  );
}
