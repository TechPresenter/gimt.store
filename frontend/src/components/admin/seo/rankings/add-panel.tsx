'use client';

import { useState } from 'react';
import { TextareaField } from '@/components/admin/kit/form';
import { SlideOverForm } from '@/components/admin/kit/slide-over';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { number, plural } from '@/lib/format';
import type { SeoKeywordsAdded, SeoRankings } from '@/types/seo';
import { TagField } from './tag-field';

/** "3 words added, 2 were on the list already" */
export const addedText = ({ added, known }: SeoKeywordsAdded) => [(added > 0 || !known) && `${plural(added, 'word')} added`, known > 0 && `${number(known)} already on the list`].filter(Boolean).join(', ');

interface AddPanelProps {
  open: boolean;
  onClose: () => void;
  overview: Pick<SeoRankings, 'words' | 'limit' | 'tags'>;
  onAdded: () => void;
}

export function AddPanel({ open, onClose, overview: { words, limit, tags }, onAdded }: AddPanelProps) {
  const toast = useToast();
  const [refused, setRefused] = useState<SeoKeywordsAdded['refused']>([]);
  const form = useAdminForm({
    initial: { text: '', tag: '' },
    check: ({ text }): Record<string, string> => (text.trim() ? {} : { text: 'Enter at least one word.' }),
    save: ({ text, tag }) => adminApi.post<SeoKeywordsAdded>('/seo/rankings', { text, tag: tag.trim() }),
    onSaved: (result) => {
      if (result.added) onAdded();
      setRefused(result.refused);
      // What was refused stays in the field, so that it can be corrected there.
      if (result.refused.length) form.reset({ text: result.refused.map(({ text }) => text).join('\n'), tag: form.values.tag });
      else onClose();
      if (result.added || result.known) toast.success(addedText(result));
    },
  });
  const left = Math.max(0, limit - words);
  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title="Add search words" saveLabel="Add words">
      {refused.length > 0 && (
        <Alert tone="warning" title={`${plural(refused.length, 'line')} could not be added`}>
          <ul className="grid gap-1">
            {refused.map(({ line, text, message }) => (
              <li key={line}>
                <b className="font-semibold wrap-anywhere text-ink-900">{text}</b>: {message}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      <TextareaField form={form} name="text" label="Search words" required rows={9} placeholder={'ncert books class 10\nssc cgl books, /category/ssc'} hint={`One per line. After a comma you can name the page of the shop that should be found. ${left ? `${plural(left, 'more word')} can be followed.` : `All ${number(limit)} places are taken. Remove a word first.`}`} />
      <TagField form={form} tags={tags} />
    </SlideOverForm>
  );
}
