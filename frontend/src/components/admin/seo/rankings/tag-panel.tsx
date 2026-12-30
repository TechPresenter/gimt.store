'use client';

import { SlideOverForm } from '@/components/admin/kit/slide-over';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { plural } from '@/lib/format';
import type { SeoKeyword, SeoRankings } from '@/types/seo';
import { TagField } from './tag-field';

interface TagPanelProps {
  open: boolean;
  onClose: () => void;
  words: SeoKeyword[];
  tags: SeoRankings['tags'];
  onSaved: () => void;
}

/** The same tag for all selected words. */
export function TagPanel({ open, onClose, words, tags, onSaved }: TagPanelProps) {
  const form = useAdminForm({
    initial: { tag: words.every(({ tag }) => tag === words[0]?.tag) ? (words[0]?.tag ?? '') : '' },
    save: ({ tag }) => adminApi.post('/seo/rankings/bulk', { ids: words.map(({ id }) => id), action: 'tag', tag: tag.trim() }),
    savedMessage: 'Tag saved',
    onSaved: () => {
      onClose();
      onSaved();
    },
  });
  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title={`Tag for ${plural(words.length, 'word')}`} description="It replaces the tag the words have now." saveLabel="Save tag">
      <TagField form={form} tags={tags} />
    </SlideOverForm>
  );
}
