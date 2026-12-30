'use client';

import { use, useState, type SyntheticEvent } from 'react';
import { Button } from '@/components/ui/button';
import { RadioCards } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { freeSlug, slugOf } from '@/lib/admin/design/document';
import { useEditor } from '@/lib/admin/design/use-editor';
import type { SectionType } from '@/types/design';
import { PanelsContext } from '../studio-ui';

type Start = 'empty' | 'sale' | 'course' | 'info';
/** Sections a new page begins with. */
const STARTS: { value: Start; title: string; description: string; sections: SectionType[] }[] = [
  { value: 'sale', title: 'Sale or campaign', description: 'Banner, countdown, products and questions', sections: ['image_banner', 'countdown', 'products', 'trust_bar', 'faq'] },
  { value: 'course', title: 'Course or exam', description: 'Picture with text, benefits, books and reviews', sections: ['image_text', 'features', 'products', 'testimonials', 'newsletter'] },
  { value: 'info', title: 'Information', description: 'Text and questions with answers', sections: ['rich_text', 'faq'] },
  { value: 'empty', title: 'Empty page', description: 'Start from nothing', sections: [] },
];

export function NewPageDialog(props: { open: boolean; onClose: () => void }) {
  return (
    <Modal {...props} size="md" title="New page" description="It gets its own address, which you can use in the menu, in e-mails and in ads.">
      <NewPageForm onClose={props.onClose} />
    </Modal>
  );
}

function NewPageForm({ onClose }: { onClose: () => void }) {
  const editor = useEditor();
  const panels = use(PanelsContext);
  const [title, setTitle] = useState('');
  /** null: made from the title. */
  const [address, setAddress] = useState<string | null>(null);
  const [start, setStart] = useState<Start>('sale');
  const [error, setError] = useState<{ title?: string; address?: string }>({});
  const slug = address ?? slugOf(title);

  function onSubmit(event: SyntheticEvent) {
    event.preventDefault();
    const { doc } = editor.state;
    if (!title.trim()) return setError({ title: 'Give the page a name.' });
    if (doc.pages.some((page) => page.slug === slugOf(slug))) return setError({ address: 'Another page has this address already.' });
    const sections = STARTS.find(({ value }) => value === start)?.sections ?? [];
    editor.addPage(
      { title: title.trim(), slug: freeSlug(doc, slug || title), seo_title: null, seo_description: null, og_image: null, noindex: false, active: true },
      sections.flatMap((type) => editor.schema.sections.find((entry) => entry.type === type)?.blank ?? []),
    );
    panels?.setPanel('sections');
    onClose();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-5">
      <Field label="Name of the page" error={error.title} required>
        <Input data-autofocus value={title} maxLength={90} placeholder="Diwali Sale" onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="Address" error={error.address} hint="Small letters, numbers and hyphens.">
        <Input value={slug} maxLength={80} onChange={(e) => setAddress(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-'))} leading="/p/" />
      </Field>
      <RadioCards legend="Start with" options={STARTS} value={start} onChange={setStart} className="sm:grid-cols-2" />
      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Create page</Button>
      </div>
    </form>
  );
}
