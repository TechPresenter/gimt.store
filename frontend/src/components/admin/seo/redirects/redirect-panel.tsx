'use client';

import { FormField, TextField } from '@/components/admin/kit/form';
import { Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { AdminRedirect } from '@/types/seo';
import { RecordPanel } from '../../catalog/record-panel';
import { toPath } from '../shared';

export const CODES = [
  { value: '301', label: 'For good (301)' },
  { value: '302', label: 'For some time (302)' },
  { value: '308', label: 'For good, strict (308)' },
  { value: '307', label: 'For some time, strict (307)' },
];

/** An existing redirect, or the start of a new one, e.g. from an address that was not found. */
export type RedirectDraft = Omit<AdminRedirect, 'id' | 'hits'> & { id?: number };
const BLANK: RedirectDraft = { from_path: '', to_path: '', code: 301 };

export function RedirectPanel({ open, onClose, redirect, onSaved }: { open: boolean; onClose: () => void; redirect: RedirectDraft | null; onSaved: () => void }) {
  const { id, from_path, to_path, code } = redirect ?? BLANK;
  const form = useAdminForm({
    initial: { from_path, to_path, code },
    check: (values) => {
      const problems: Record<string, string> = {};
      if (!toPath(values.from_path).startsWith('/')) problems.from_path = 'Enter an address that starts with /.';
      if (!toPath(values.to_path).startsWith('/')) problems.to_path = 'Enter an address that starts with /.';
      return problems;
    },
    save: (values) => {
      const body = { code: values.code, from_path: toPath(values.from_path), to_path: toPath(values.to_path) };
      return id ? adminApi.put(`/seo/redirects/${id}`, body) : adminApi.post('/seo/redirects', body);
    },
    savedMessage: 'Redirect saved. It works from now on.',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <RecordPanel resource="seo" open={open} onClose={onClose} form={form} title={id ? 'Edit redirect' : 'Add redirect'}>
      <TextField form={form} name="from_path" label="Old address" required placeholder="/old-page" hint="The part after the name of the website, without anything after a question mark." />
      <TextField form={form} name="to_path" label="Leads to" required placeholder="/category/books-textbooks" hint="A page of this shop. Choose the page that answers the same question; if there is none, a category is better than the homepage." />
      <FormField form={form} name="code" label="Kind" hint="“For good” tells Google to replace the old address with the new one.">
        {(f) => <Select value={String(f.value)} disabled={f.disabled} options={CODES} onChange={(e) => f.onChange(Number(e.target.value) as AdminRedirect['code'])} />}
      </FormField>
    </RecordPanel>
  );
}
