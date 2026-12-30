import { useId } from 'react';
import { TextField } from '@/components/admin/kit/form';
import type { AdminForm, Path } from '@/lib/admin/use-admin-form';
import type { SeoRankings } from '@/types/seo';

/** One tag; the ones in use are offered while typing. */
export function TagField<T extends { tag: string }>({ form, tags }: { form: AdminForm<T>; tags: SeoRankings['tags'] }) {
  const id = useId();
  return (
    <>
      <TextField form={form} name={'tag' as Path<T>} label="Tag" maxLength={40} list={id} placeholder="For example: School books" hint="Groups words, so that you can look at them together. Leave it empty for none." />
      <datalist id={id}>
        {tags.map(({ tag }) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>
    </>
  );
}
