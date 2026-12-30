'use client';

import { ExternalLink, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Form, FormField, FormLayout, FormSection, SaveBar, SelectField, TextField, TextareaField } from '@/components/admin/kit/form';
import { ImagePicker } from '@/components/admin/kit/image-picker';
import { DateTimeInput, SlugInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { RichTextEditor } from '@/components/admin/kit/rich-text-editor';
import { Loaded } from '@/components/admin/kit/states';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { slugify } from '@/lib/admin/slug';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { changes, useAdminForm, type AdminForm } from '@/lib/admin/use-admin-form';
import { dateTime } from '@/lib/format';
import { routes } from '@/lib/urls';
import type { AdminBlogPost } from '@/types/admin';
import { useDelete, valuesFrom } from '../record';
import { SeoSection } from '../seo-fields';
import { useListedRecord } from '../use-listed-record';
import { isPlanned } from './post-list';

const BLANK = {
  title: '',
  slug: '',
  excerpt: null as string | null,
  body: '',
  cover: null as string | null,
  topic: null as string | null,
  author_name: null as string | null,
  status: 'draft' as AdminBlogPost['status'],
  published_at: null as string | null,
  seo_title: null as string | null,
  seo_description: null as string | null,
};
type Values = typeof BLANK;

const CRUMBS = [{ label: 'Blog', href: '/admin/cms/blog' }];

export function PostNew() {
  return <PostForm post={null} />;
}

export function PostEdit({ id }: { id: string }) {
  const post = useListedRecord<AdminBlogPost>('/cms/posts', Number(id));
  return (
    <Loaded of={post} backHref="/admin/cms/blog">
      {(data) => <PostForm key={`${data.id}-${data.updated_at}`} post={data} onSaved={post.reload} />}
    </Loaded>
  );
}

function PostForm({ post, onSaved }: { post: AdminBlogPost | null; onSaved?: () => void }) {
  const router = useRouter();
  const remove = useDelete();
  const { can, user } = useAdmin();
  const readOnly = !can('cms', 'edit');
  const others = useAdminData<AdminBlogPost[]>('/cms/posts', { per_page: 100 });
  const topics = [...new Set((others.data ?? []).flatMap((other) => other.topic ?? []))].sort();
  const form: AdminForm<Values> = useAdminForm<Values, AdminBlogPost>({
    initial: post ? valuesFrom(BLANK, post) : { ...BLANK, author_name: user.name },
    check: ({ title, body }) => {
      const problems: Record<string, string> = {};
      if (!title.trim()) problems.title = 'Enter a title.';
      if (!body) problems.body = 'Write some text for this article.';
      return problems;
    },
    save: (values, saved) => (post ? adminApi.put<AdminBlogPost>(`/cms/posts/${post.id}`, changes(saved, values)) : adminApi.post<AdminBlogPost>('/cms/posts', values)),
    savedMessage: 'Article saved',
    onSaved: (saved) => {
      if (!post) return router.replace(`/admin/cms/blog/${saved.id}`);
      form.reset(valuesFrom(BLANK, saved));
      onSaved?.();
    },
  });
  const { values } = form;
  const planned = isPlanned(values);

  async function onDelete() {
    if (!post || !(await remove(`/cms/posts/${post.id}`, 'article', post.title, 'Its page stops working and the text cannot be brought back. To hide it, make it a draft instead.'))) return;
    form.reset();
    router.push('/admin/cms/blog');
  }

  const aside = (
    <>
      <FormSection title="Publishing">
        <SelectField form={form} name="status" label="Status" options={[{ value: 'draft', label: 'Draft, only for staff' }, { value: 'published', label: 'Published' }]} />
        <FormField form={form} name="published_at" label="Date" hint={values.status === 'draft' ? 'Used when you publish it. Leave empty for the moment of publishing.' : planned ? 'It appears by itself at this time.' : 'Choose a later time to publish it by itself.'}>
          {(f) => <DateTimeInput {...f} />}
        </FormField>
        {post && <p className="border-t border-line pt-3 text-[13px] text-ink-500">Last change: {dateTime(post.updated_at)}</p>}
      </FormSection>
      <FormSection title="Cover">
        <FormField form={form} name="cover" label="Picture" hint="Wide format, 1200 × 675 or larger. Also used when the article is shared.">
          {(f) => <ImagePicker {...f} disabled={f.disabled || readOnly} folder="blog" aspect="aspect-video" />}
        </FormField>
      </FormSection>
      <FormSection title="Details">
        <TextField form={form} name="topic" label="Topic" maxLength={60} list="blog-topics" placeholder="Study tips" />
        <datalist id="blog-topics">
          {topics.map((topic) => (
            <option key={topic} value={topic} />
          ))}
        </datalist>
        <TextField form={form} name="author_name" label="Author" maxLength={120} />
      </FormSection>
    </>
  );

  return (
    <>
      <PageHeader
        title={post?.title ?? 'Write article'}
        crumbs={CRUMBS}
        badge={post && (isPlanned(post) ? <TonePill tone="blue">Planned</TonePill> : <StatusPill set="post" value={post.status} />)}
        actions={
          post?.status === 'published' && !isPlanned(post) && (
            <Button variant="outline" href={routes.post(post.slug)} target="_blank" icon={<ExternalLink size={16} />}>
              View in store
            </Button>
          )
        }
      />
      <Form form={form}>
        <fieldset disabled={readOnly} className="contents">
          <FormLayout aside={aside}>
            <FormSection title="Article">
              <TextField form={form} name="title" label="Title" required maxLength={200} />
              <TextareaField form={form} name="excerpt" label="Summary" rows={2} max={400} hint="Two sentences for the list of articles." />
              <FormField form={form} name="body" label="Text" required hint="Short paragraphs with a “Heading 2” for each part are easy to read on a phone.">
                {(f) => <RichTextEditor value={f.value} onChange={(html) => f.onChange(html ?? '')} disabled={f.disabled || readOnly} folder="blog" minHeight="24rem" />}
              </FormField>
              <FormField form={form} name="slug" label="Web address" hint={post ? 'The old address of a published article keeps working.' : undefined}>
                {(f) => <SlugInput {...f} from={values.title} prefix="/blog/" />}
              </FormField>
            </FormSection>
            <SeoSection form={form} path={routes.post(slugify(values.slug || values.title) || '…')} title={values.title} description={values.excerpt ?? values.body} />
          </FormLayout>
        </fieldset>
        {!readOnly && (
          <SaveBar form={form} always={!post} saveLabel={values.status === 'draft' ? 'Save draft' : planned ? 'Save and plan' : post?.status === 'published' ? 'Save changes' : 'Publish'}>
            {post && (
              <Button variant="ghost" size="sm" className="text-rose! hover:bg-rose-soft!" icon={<Trash2 size={16} />} onClick={() => void onDelete()}>
                Delete
              </Button>
            )}
          </SaveBar>
        )}
      </Form>
    </>
  );
}
