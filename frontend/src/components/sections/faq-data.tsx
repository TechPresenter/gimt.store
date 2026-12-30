'use client';

import type { SectionSettings } from '@/types/design';
import { JsonLd } from '@/components/ui/json-ld';
import { useT } from '@/lib/i18n';
import { faqLd } from '@/lib/json-ld';

/** The questions for search engines, with words in braces such as {support_phone} filled in as on the page. */
export function FaqData({ items }: Pick<SectionSettings['faq'], 'items'>) {
  const t = useT();
  return <JsonLd data={faqLd([{ topic: '', items: items.map(({ question, answer }, i) => ({ id: i, question: t.text(question), answer: t.text(answer) })) }])} />;
}
