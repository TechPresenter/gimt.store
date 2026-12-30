'use client';

import { ExternalLink, MessageCircleQuestionMark, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { FormField, SwitchField, TextField } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { RichTextEditor } from '@/components/admin/kit/rich-text-editor';
import { usePanel } from '@/components/admin/kit/slide-over';
import { SortableList } from '@/components/admin/kit/sortable-list';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { plainText } from '@/lib/text';
import { routes } from '@/lib/urls';
import type { AdminFaq } from '@/types/admin';
import { nextOrder, saveOrder } from '../arrange-panel';
import { inOrder, OrderBar } from '../order-bar';
import { useDelete, valuesFrom } from '../record';
import { RecordPanel } from '../record-panel';
import { openInStore, RowMenu } from '../row-menu';

const BLANK = { topic: '', question: '', answer: '', sort_order: 0, is_active: true };

export function FaqPage() {
  const saved = useAdminData<AdminFaq[]>('/cms/faqs', { per_page: 100, sort: 'order' });
  const { can } = useAdmin();
  const editable = can('cms', 'edit');
  const remove = useDelete();
  const panel = usePanel<Partial<AdminFaq>>({ newFromUrl: true });
  /** Ids in their new order; null = as saved. */
  const [order, setOrder] = useState<number[] | null>(null);
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');

  const faqs = inOrder(saved.data ?? [], order);
  const topics = [...new Set(faqs.map((faq) => faq.topic))];
  const words = query.trim().toLowerCase();
  const shown = faqs.filter((faq) => (!topic || faq.topic === topic) && (!words || `${faq.question} ${plainText(faq.answer)}`.toLowerCase().includes(words)));

  async function onDelete(faq: AdminFaq) {
    if (await remove(`/cms/faqs/${faq.id}`, 'question', faq.question, 'It disappears from the help page. To hide it, switch it off instead.')) saved.reload();
  }

  /** The questions of one topic change places; the topics keep theirs. */
  const reorder = (name: string, next: AdminFaq[]) => setOrder(topics.flatMap((other) => (other === name ? next : faqs.filter((faq) => faq.topic === other)).map((faq) => faq.id)));

  const add = editable && (
    <Button icon={<Plus size={17} />} onClick={() => panel.show({ topic, sort_order: nextOrder(faqs) })}>
      Add question
    </Button>
  );

  return (
    <>
      <PageHeader
        title="FAQs"
        actions={
          <>
            <Button variant="outline" icon={<ExternalLink size={16} />} onClick={() => openInStore(routes.help)}>
              View help page
            </Button>
            {add}
          </>
        }
      />
      <Loaded of={saved}>
        {() => (
          <>
            <Card className="mb-4 flex flex-wrap items-center gap-3">
              <Input type="search" aria-label="Search questions" placeholder="Search questions and answers" value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-0 flex-1 basis-56 md:max-w-sm" />
              <div role="group" aria-label="Topic" className="flex flex-wrap gap-1.5">
                {['', ...topics].map((name) => (
                  <button key={name} type="button" aria-pressed={topic === name} onClick={() => setTopic(name)} className={cn('min-h-9 rounded-full border px-3.5 text-[13px] font-semibold', topic === name ? 'border-brand-600 bg-brand-600 text-on-brand' : 'border-line bg-surface text-ink-600 hover:border-brand-300 hover:text-brand-700')}>
                    {name || 'All topics'}
                  </button>
                ))}
              </div>
            </Card>
            {shown.length === 0 && (
              <Card>
                <EmptyState compact icon={<MessageCircleQuestionMark />} title={faqs.length ? 'No question found' : 'No questions yet'} text={faqs.length ? 'Try another word or topic.' : 'Answer what customers ask you most often.'} action={!faqs.length && add} />
              </Card>
            )}
            <div className="grid gap-4">
              {topics.map((name) => {
                const items = shown.filter((faq) => faq.topic === name);
                if (!items.length) return null;
                return (
                  <Card key={name} flush>
                    <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
                      <h2 className="text-base">{name}</h2>
                      <span className="text-[13px] text-ink-500">{plural(items.length, 'question')}</span>
                    </div>
                    <SortableList label={name} items={items} itemKey={(faq) => faq.id} itemLabel={(faq) => faq.question} onChange={(next) => reorder(name, next)} disabled={!editable || !!words} className="divide-y divide-line" itemClass="flex items-center gap-2 py-2.5 pr-2 pl-4">
                      {(faq, _, handle) => (
                        <>
                          <button type="button" onClick={() => panel.show(faq)} className="group min-w-0 flex-1 text-left">
                            <span className="font-semibold text-ink-900 group-hover:text-brand-700">{faq.question}</span>
                            <span className="line-clamp-1 text-[13px] text-ink-500">{plainText(faq.answer)}</span>
                          </button>
                          {!faq.is_active && <TonePill tone="gray">Hidden</TonePill>}
                          <span className="max-sm:hidden">{handle}</span>
                          <RowMenu
                            name={faq.question}
                            items={[
                              { label: editable ? 'Edit' : 'View details', icon: <Pencil size={16} />, onSelect: () => panel.show(faq) },
                              editable && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(faq) },
                            ]}
                          />
                        </>
                      )}
                    </SortableList>
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </Loaded>
      <OrderBar
        changed={!!order}
        onDiscard={() => setOrder(null)}
        onSave={async () => {
          await saveOrder('/cms/faqs', faqs);
          setOrder(null);
          saved.reload();
        }}
      />
      <FaqPanel key={panel.key} open={panel.open} onClose={panel.close} faq={panel.item} topics={topics} onSaved={saved.reload} />
    </>
  );
}

function FaqPanel({ open, onClose, faq, topics, onSaved }: { open: boolean; onClose: () => void; faq: Partial<AdminFaq> | null; topics: string[]; onSaved: () => void }) {
  const { can } = useAdmin();
  const form = useAdminForm({
    initial: valuesFrom(BLANK, faq),
    check: ({ topic, question, answer }) => {
      const problems: Record<string, string> = {};
      if (!topic.trim()) problems.topic = 'Choose or type a topic.';
      if (!question.trim()) problems.question = 'Enter the question.';
      if (!answer) problems.answer = 'Write an answer.';
      return problems;
    },
    save: (values, saved) => (faq?.id ? adminApi.put(`/cms/faqs/${faq.id}`, changes(saved, values)) : adminApi.post('/cms/faqs', values)),
    savedMessage: faq?.id ? 'Question saved' : 'Question added',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <RecordPanel resource="cms" wide open={open} onClose={onClose} form={form} title={faq?.id ? faq.question : 'Add question'}>
      <TextField form={form} name="topic" label="Topic" required maxLength={60} list="faq-topics" placeholder="Shipping" hint="Questions with the same topic stand together." />
      <datalist id="faq-topics">
        {topics.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <TextField form={form} name="question" label="Question" required maxLength={255} />
      <FormField form={form} name="answer" label="Answer" required>
        {(f) => <RichTextEditor value={f.value} onChange={(html) => f.onChange(html ?? '')} disabled={f.disabled || !can('cms', 'edit')} folder="pages" />}
      </FormField>
      <SwitchField form={form} name="is_active" label="Visible on the help page" />
    </RecordPanel>
  );
}
