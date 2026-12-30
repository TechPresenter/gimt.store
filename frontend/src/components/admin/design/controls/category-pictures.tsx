'use client';

import { ExternalLink, Globe } from 'lucide-react';
import { useState } from 'react';
import { IconInput, TintInput } from '@/components/admin/catalog/look-fields';
import { FormField, TextField } from '@/components/admin/kit/form';
import { ImagePicker } from '@/components/admin/kit/image-picker';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { AdminCategory } from '@/types/admin';
import { useControls } from './context';
import { ItemList } from './item-list';

/** Pictures, icons and colours of the main categories. They belong to the catalogue, so they have their own save button. */
export function CategoryPictures() {
  const { can } = useAdmin();
  const { data, error, reload } = useAdminData<AdminCategory[]>(can('categories') ? '/categories' : null);
  if (!can('categories')) return null;
  const rows = data?.filter((category) => category.is_active).map((category) => ({ id: String(category.id), category }));
  return (
    <section>
      <h3 className="text-[13px]">Pictures of your categories</h3>
      <p className="mt-1.5 mb-3 flex items-start gap-2 rounded-lg bg-brand-50 px-3 py-2.5 text-[13px] leading-snug text-ink-600">
        <Globe size={16} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
        These belong to the category itself. A change shows everywhere in the shop as soon as you save it, without publishing.
      </p>
      {error ? (
        <Alert tone="error" action={<Button size="sm" variant="outline" onClick={reload}>Try again</Button>}>{error.message}</Alert>
      ) : !rows ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : (
        <ItemList
          label="Main categories"
          items={rows}
          onChange={() => undefined}
          disabled
          title={({ category }) => category.name}
          note={({ category }) => (category.image ? 'Has a picture' : category.icon ? 'Shows its icon' : <span className="text-amber-ink">No picture yet</span>)}
          thumb={({ category }) => <CategoryThumb category={category} />}
        >
          {({ category }) => <CategoryForm key={category.id} category={category} onSaved={reload} />}
        </ItemList>
      )}
      <Button variant="ghost" size="sm" href="/admin/categories" target="_blank" icon={<ExternalLink size={15} />} className="mt-2">
        All settings of the categories
      </Button>
    </section>
  );
}

const CategoryThumb = ({ category: { image, icon, tint } }: { category: AdminCategory }) => (
  <span aria-hidden style={{ backgroundColor: tint ?? undefined }} className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-soft text-brand-700">
    {image ? <MediaImage src={image} alt="" width={36} height={36} className="size-full object-contain p-0.5" /> : icon && <Icon name={icon} size={19} />}
  </span>
);

function CategoryForm({ category, onSaved }: { category: AdminCategory; onSaved: () => void }) {
  const { can } = useAdmin();
  const controls = useControls();
  const mayEdit = can('categories', 'edit') && !controls.disabled;
  const { image, icon, tint, tagline } = category;
  const form = useAdminForm({
    initial: { image, icon, tint, tagline },
    // The address stores the whole category, so everything this form does not show is sent back as it is.
    save: (values) => {
      const { parent_id, name, short_name, slug, description, sort_order, is_active, show_in_menu, seo_title, seo_description, seo_content } = category;
      return adminApi.put<AdminCategory>(`/categories/${category.id}`, { parent_id, name, short_name, slug, description, sort_order, is_active, show_in_menu, seo_title, seo_description, seo_content, ...values });
    },
    savedMessage: `${category.name}: saved for the whole shop`,
    onSaved,
  });
  return (
    <form onSubmit={form.submit} noValidate className="grid grid-cols-1 gap-4">
      {form.error && <Alert tone="error">{form.error}</Alert>}
      <FormField form={form} name="image" label="Picture" disabled={!mayEdit}>
        {(f) => <ImagePicker {...f} folder="categories" aspect="aspect-[16/10]" />}
      </FormField>
      <FormField form={form} name="icon" label="Icon" hint="In the menu, and where there is no picture." disabled={!mayEdit}>
        {(f) => <IconInput {...f} />}
      </FormField>
      <FormField form={form} name="tint" label="Colour behind it" disabled={!mayEdit}>
        {(f) => <TintInput {...f} />}
      </FormField>
      <TextField form={form} name="tagline" label="Short line under the name" maxLength={160} disabled={!mayEdit} />
      {mayEdit && (
        <Button type="submit" size="sm" loading={form.saving} disabled={!form.dirty}>
          Save for the whole shop
        </Button>
      )}
    </form>
  );
}
