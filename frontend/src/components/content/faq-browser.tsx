'use client';

import { Search, SearchX } from 'lucide-react';
import { useState } from 'react';
import type { FaqGroup } from '@/types/api';
import { Accordion } from '@/components/ui/accordion';
import { Pill } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Html } from '@/components/ui/html';
import { Input } from '@/components/ui/input';
import { plural } from '@/lib/format';
import { plainText } from '@/lib/text';
import { routes } from '@/lib/urls';

/** FAQs by topic with a search that needs every word to appear in the question or answer. */
export function FaqBrowser({ groups }: { groups: FaqGroup[] }) {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<string | null>(null);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = groups
    .filter((group) => words.length > 0 || topic === null || group.topic === topic)
    .map((group) => ({
      ...group,
      items: group.items.filter(({ question, answer }) => {
        const text = `${group.topic} ${question} ${plainText(answer)}`.toLowerCase();
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((group) => group.items.length > 0);
  const count = matches.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <div className="min-w-0">
      <Field label="Search the help topics" hideLabel>
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, for example: cancel order" leading={<Search size={18} aria-hidden />} />
      </Field>
      <div className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
        <Pill active={topic === null && !words.length} onClick={() => (setTopic(null), setQuery(''))} className="min-h-10">
          All topics
        </Pill>
        {groups.map((group) => (
          <Pill key={group.topic} active={topic === group.topic && !words.length} onClick={() => (setTopic(group.topic), setQuery(''))} className="min-h-10">
            {group.topic}
          </Pill>
        ))}
      </div>
      <p role="status" className={words.length ? 'mt-4 text-[13px] text-ink-500' : 'sr-only'}>
        {words.length > 0 && `${plural(count, 'answer')} found`}
      </p>
      {matches.map((group) => (
        <section key={group.topic} className="mt-7">
          <h2 className="mb-3 text-xl">{group.topic}</h2>
          <Accordion items={group.items.map(({ question, answer }) => ({ title: question, content: <Html html={answer} className="prose" /> }))} />
        </section>
      ))}
      {count === 0 && (
        <EmptyState icon={<SearchX />} title="No answer found" text="Try other words, or write to us and we will help you." action={<Button href={routes.contact}>Contact us</Button>} />
      )}
    </div>
  );
}
