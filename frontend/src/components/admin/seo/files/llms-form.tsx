'use client';

import { FileDown, Type } from 'lucide-react';
import { useState } from 'react';
import { Form, FormLayout, FormSection, SaveBar, SwitchField, TextareaField } from '@/components/admin/kit/form';
import { Alert } from '@/components/ui/alert';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { SeoLlms } from '@/types/seo';
import { ShopLink, shown, useCanEditSeo } from '../shared';

export function LlmsForm({ llms }: { llms: SeoLlms }) {
  const canEdit = useCanEditSeo();
  const [saved, setSaved] = useState(llms);
  const form = useAdminForm({
    initial: llms.settings,
    save: (values) => shown(adminApi.put<SeoLlms>('/seo/llms', values)),
    savedMessage: 'llms.txt saved',
    onSaved: setSaved,
  });
  return (
    <Form form={form}>
      <FormLayout
        aside={
          <FormSection title="The file" icon={FileDown} description={form.dirty ? 'As it was saved last' : undefined} action={saved.settings.is_active && <ShopLink path="/llms.txt" className="text-[13px]" />}>
            {!form.values.is_active && <Alert>The file is switched off. This is what it would contain.</Alert>}
            <pre className="max-h-[32rem] overflow-auto rounded-xl border border-line bg-soft p-3 text-[13px] leading-5 whitespace-pre-wrap text-ink-900">{saved.text}</pre>
          </FormSection>
        }
      >
        <fieldset disabled={!canEdit} className="grid min-w-0 gap-4">
          <FormSection title="Your texts" icon={Type} help="Categories, offers, help pages and contact details are added by themselves.">
            <SwitchField form={form} name="is_active" label="Offer llms.txt" hint="Off = the address answers “not found”." />
            <TextareaField form={form} name="intro" label="The shop in one or two sentences" rows={3} max={500} hint="Empty = the slogan and description from the general settings." />
            <TextareaField form={form} name="notes" label="What assistants should know" rows={5} max={3000} placeholder="Books are new and original. Schools can order in bulk with a quotation." />
          </FormSection>
        </fieldset>
      </FormLayout>
      {canEdit && <SaveBar form={form} />}
    </Form>
  );
}
