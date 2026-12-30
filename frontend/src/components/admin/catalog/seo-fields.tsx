'use client';

import { FormSection, TextareaField, TextField } from '@/components/admin/kit/form';
import type { AdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import { excerpt } from '@/lib/text';

const STORE = 'GIMT.Store';
export const TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;

const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

interface GooglePreviewProps {
  /** Storefront path. */
  path: string;
  title: string;
  description: string;
}

/** How a page looks among Google's results. */
export function GooglePreview({ path, title, description }: GooglePreviewProps) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface p-4" role="group" aria-label="Preview in Google">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
          G
        </span>
        <p className="min-w-0 text-xs leading-tight text-[#4d5156]">
          <span className="block text-sm text-[#202124]">{STORE}</span>
          <span className="block truncate">gimt.store{path.split('/').filter(Boolean).map((part) => ` › ${part}`).join('')}</span>
        </p>
      </div>
      <p className="mt-2 text-lg leading-snug break-words text-[#1a0dab]">{cut(title || 'Page title', TITLE_MAX)}</p>
      <p className="mt-1 text-sm leading-snug break-words text-[#4d5156]">{cut(description || 'Without a description Google picks some words from the page.', DESCRIPTION_MAX)}</p>
    </div>
  );
}

export const Counter = ({ length, max }: { length: number; max: number }) => (
  <span className={cn('text-xs', length > max ? 'font-semibold text-rose' : 'text-ink-500')}>
    {length} / {max}
  </span>
);

export interface SeoValues {
  seo_title: string | null;
  seo_description: string | null;
}

interface SeoFieldsProps<T extends SeoValues> {
  form: AdminForm<T>;
  path: string;
  /** What the store uses while a field is empty. */
  title: string;
  description: string | null;
}

/** Search engine title and description with a live Google preview. */
export function SeoFields<T extends SeoValues>({ form, path, title, description }: SeoFieldsProps<T>) {
  // Only the two shared fields are used here, which every T has.
  const seo = form as unknown as AdminForm<SeoValues>;
  const { seo_title, seo_description } = seo.values;
  const fallback = excerpt(description ?? '', DESCRIPTION_MAX);
  return (
    <>
      <GooglePreview path={path} title={seo_title || (title && `${title} | ${STORE}`)} description={seo_description || fallback} />
      <TextField
        form={seo}
        name="seo_title"
        label="Title for search engines"
        placeholder={title}
        aside={<Counter length={(seo_title ?? '').length} max={TITLE_MAX} />}
        hint={`Leave empty to use the name. Google cuts titles after about ${TITLE_MAX} letters.`}
      />
      <TextareaField form={seo} name="seo_description" label="Description for search engines" rows={3} max={DESCRIPTION_MAX} placeholder={fallback} hint="One or two sentences that make people want to open the page." />
    </>
  );
}

export const SeoSection = <T extends SeoValues>({ id, ...props }: SeoFieldsProps<T> & { id?: string }) => (
  <div id={id}>
    <FormSection title="Search engines">
      <SeoFields {...props} />
    </FormSection>
  </div>
);
