'use client';

import { Trash2 } from 'lucide-react';
import { FormField, SwitchField, TextField, TextareaField } from '@/components/admin/kit/form';
import { ImagePicker } from '@/components/admin/kit/image-picker';
import { SlugInput } from '@/components/admin/kit/inputs';
import { RichTextEditor } from '@/components/admin/kit/rich-text-editor';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { slugify } from '@/lib/admin/slug';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { routes } from '@/lib/urls';
import type { AdminCategory } from '@/types/admin';
import { IconInput, TintInput } from '../look-fields';
import { valuesFrom } from '../record';
import { RecordPanel } from '../record-panel';
import { SeoFields } from '../seo-fields';

const BLANK = {
  parent_id: null as number | null,
  name: '',
  short_name: null as string | null,
  slug: '',
  tagline: null as string | null,
  description: null as string | null,
  icon: null as string | null,
  image: null as string | null,
  tint: null as string | null,
  sort_order: 0,
  is_active: true,
  show_in_menu: true,
  seo_title: null as string | null,
  seo_description: null as string | null,
  seo_content: null as string | null,
};

interface CategoryPanelProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  /** Without an id it is a new category, with the parent and position to start from. */
  category: Partial<AdminCategory> | null;
  tree: AdminCategory[];
  onDelete: (category: AdminCategory) => void;
}

export function CategoryPanel({ open, onClose, onSaved, category, tree, onDelete }: CategoryPanelProps) {
  const { can } = useAdmin();
  const id = category?.id;
  const form = useAdminForm({
    initial: valuesFrom(BLANK, category),
    save: (values, saved) => (id ? adminApi.put(`/categories/${id}`, changes(saved, values)) : adminApi.post('/categories', values)),
    check: ({ name }): Record<string, string> => (name.trim() ? {} : { name: 'Enter a name.' }),
    savedMessage: id ? 'Category saved' : 'Category added',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  const { values } = form;
  const parent = tree.find((entry) => entry.id === values.parent_id);
  const hasChildren = !!category?.children?.length;
  const prefix = parent ? `${routes.category(parent.slug)}/` : '/category/';

  return (
    <RecordPanel
      resource="categories"
      wide
      open={open}
      onClose={onClose}
      form={form}
      title={id ? category.name : values.parent_id ? 'Add subcategory' : 'Add category'}
      extra={
        !!id && can('categories', 'edit') && (
          <Button variant="ghost" className="text-rose! hover:bg-rose-soft!" icon={<Trash2 size={16} />} onClick={() => onDelete(category as AdminCategory)}>
            Delete
          </Button>
        )
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField form={form} name="name" label="Name" required maxLength={120} />
        <TextField form={form} name="short_name" label="Short name" maxLength={60} hint="For narrow places such as the homepage strip." />
        <FormField form={form} name="parent_id" label="Belongs to" hint={hasChildren ? 'It has subcategories, so it stays a main category.' : 'Products are placed in subcategories.'}>
          {(f) => (
            <Select
              value={f.value === null ? '' : String(f.value)}
              disabled={f.disabled || hasChildren}
              onChange={(e) => f.onChange(e.target.value ? Number(e.target.value) : null)}
              options={[{ value: '', label: 'Nothing: it is a main category' }, ...tree.filter((entry) => entry.id !== id).map((entry) => ({ value: String(entry.id), label: entry.name }))]}
            />
          )}
        </FormField>
        <FormField form={form} name="slug" label="Web address" hint={id ? 'The old address keeps working.' : undefined}>
          {(f) => <SlugInput {...f} from={values.name} prefix={prefix} />}
        </FormField>
      </div>
      <TextField form={form} name="tagline" label="Tagline" maxLength={160} hint="One short line under the name." />
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <FormField form={form} name="image" label="Picture">
          {(f) => <ImagePicker {...f} folder="categories" />}
        </FormField>
        <div className="grid content-start gap-4">
          <FormField form={form} name="icon" label="Icon" hint="Used in the menu, and where there is no picture.">
            {(f) => <IconInput {...f} />}
          </FormField>
          <FormField form={form} name="tint" label="Tile colour">
            {(f) => <TintInput {...f} />}
          </FormField>
        </div>
      </div>
      <TextareaField form={form} name="description" label="Introduction" rows={3} hint="Shown at the top of the category page." />
      <div className="grid gap-4 rounded-xl border border-line p-4 sm:grid-cols-2">
        <SwitchField form={form} name="is_active" label="Visible in the store" hint="When off, its page is closed and its products cannot be bought." />
        <SwitchField form={form} name="show_in_menu" label="Show in the menu" />
      </div>
      <h3 className="mt-2 text-base">Search engines</h3>
      <SeoFields form={form} path={`${prefix}${slugify(values.slug || values.name) || '…'}`} title={values.name} description={values.description ?? values.tagline} />
      <FormField form={form} name="seo_content" label="Text below the products" hint="Helps customers choose, and helps the page to be found. A few paragraphs with subheadings are enough.">
        {(f) => <RichTextEditor {...f} disabled={f.disabled || !can('categories', 'edit')} folder="categories" />}
      </FormField>
    </RecordPanel>
  );
}
