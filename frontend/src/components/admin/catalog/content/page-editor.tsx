'use client';

import { ExternalLink } from 'lucide-react';
import { Form, FormField, FormLayout, FormSection, SaveBar, SwitchField, TextField } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { RichTextEditor } from '@/components/admin/kit/rich-text-editor';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { changes, useAdminForm, type AdminForm } from '@/lib/admin/use-admin-form';
import { dateTime } from '@/lib/format';
import type { AdminPage } from '@/types/admin';
import { valuesFrom } from '../record';
import { SeoSection } from '../seo-fields';
import { useListedRecord } from '../use-listed-record';
import { PAGE_PATHS } from './page-list';

const BLANK = { slug: '', title: '', body: '', is_active: true, seo_title: null as string | null, seo_description: null as string | null };

export function PageEdit({ id }: { id: string }) {
  const page = useListedRecord<AdminPage>('/cms/pages', Number(id));
  return (
    <Loaded of={page} backHref="/admin/cms/pages">
      {(data) => <PageForm key={data.id} page={data} />}
    </Loaded>
  );
}

function PageForm({ page }: { page: AdminPage }) {
  const { can } = useAdmin();
  const readOnly = !can('cms', 'edit');
  const path = PAGE_PATHS[page.slug];
  const form: AdminForm<typeof BLANK> = useAdminForm<typeof BLANK, AdminPage>({
    initial: valuesFrom(BLANK, page),
    check: ({ title, body }) => {
      const problems: Record<string, string> = {};
      if (!title.trim()) problems.title = 'Enter a title.';
      if (!body) problems.body = 'Write some text for this page.';
      return problems;
    },
    save: (values, saved) => adminApi.put<AdminPage>(`/cms/pages/${page.id}`, changes(saved, values)),
    savedMessage: 'Page saved',
    onSaved: (saved) => form.reset(valuesFrom(BLANK, saved)),
  });

  return (
    <>
      <PageHeader
        title={page.title}
        crumbs={[{ label: 'Pages', href: '/admin/cms/pages' }]}
        description={path ?? 'This page has no address in the store.'}
        actions={
          path && page.is_active && (
            <Button variant="outline" href={path} target="_blank" icon={<ExternalLink size={16} />}>
              View in store
            </Button>
          )
        }
      />
      <Form form={form}>
        <fieldset disabled={readOnly} className="contents">
          <FormLayout
            aside={
              <FormSection title="Visibility">
                <SwitchField form={form} name="is_active" label="Visible in the store" hint="When off, visitors get “page not found”." />
                <p className="border-t border-line pt-3 text-[13px] text-ink-500">Last change: {dateTime(page.updated_at)}</p>
              </FormSection>
            }
          >
            <FormSection title="Content">
              <TextField form={form} name="title" label="Title" required maxLength={160} />
              <FormField form={form} name="body" label="Text" required hint="Use “Heading 2” for the parts of a long page.">
                {(f) => <RichTextEditor value={f.value} onChange={(html) => f.onChange(html ?? '')} disabled={f.disabled || readOnly} folder="pages" minHeight="24rem" />}
              </FormField>
            </FormSection>
            <SeoSection form={form} path={path ?? '/'} title={form.values.title} description={form.values.body} />
          </FormLayout>
        </fieldset>
        {!readOnly && <SaveBar form={form} />}
      </Form>
    </>
  );
}
