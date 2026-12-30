'use client';

import { Braces, Files, RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Form, FormField, FormLayout, FormSection, SaveBar } from '@/components/admin/kit/form';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input, Select, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import { number, plural } from '@/lib/format';
import type { SeoPattern, SeoPatternPreview, SeoPatternText, SeoPatternType } from '@/types/seo';
import { usePreview } from '../files/use-preview';
import { readable, shown, useCanEditSeo } from '../shared';
import { DESCRIPTION_MAX, TITLE_MAX } from '@/lib/text-width';
import { WidthMeter } from './width-meter';

type Values = Record<SeoPatternType, SeoPatternText>;

/** What a variable stands for, on hover and for screen readers. */
const MEANING: Record<string, string> = {
  name: 'Name of the record',
  store: 'Name of the shop',
  summary: 'First sentences of its text',
  author: 'First author',
  brand: 'Brand',
  category: 'Category',
  exam: 'First exam',
  price: 'Selling price',
  edition: 'Edition',
  isbn: 'ISBN',
  parent: 'Category above it',
  count: 'Number of products',
  topic: 'Topic of the article',
};

export function PatternTab() {
  const patterns = useAdminData<SeoPattern[]>('/seo/patterns');
  return <Loaded of={patterns}>{(data) => <PatternForm patterns={data} onSaved={patterns.setData} />}</Loaded>;
}

function PatternForm({ patterns, onSaved }: { patterns: SeoPattern[]; onSaved: (patterns: SeoPattern[]) => void }) {
  const canEdit = useCanEditSeo();
  const [type, setType] = useState<SeoPatternType>('product');
  const form = useAdminForm({
    initial: Object.fromEntries(patterns.map(({ type, title, description }) => [type, { title, description }])) as Values,
    save: (values) => shown(adminApi.put<SeoPattern[]>('/seo/patterns', values)),
    savedMessage: 'Patterns saved. The shop uses them now.',
    onSaved,
  });
  const pattern = patterns.find((entry) => entry.type === type)!;
  const values = form.values[type];
  const wrong = patterns.filter((entry) => form.errors[`${entry.type}.title`] || form.errors[`${entry.type}.description`]);
  const isStandard = values.title === pattern.defaults.title && values.description === pattern.defaults.description;

  return (
    <Form form={form}>
      <FormLayout aside={canEdit && <PatternPreview key={type} type={type} values={values} />}>
        {wrong.length > 0 && <Alert tone="error">Please check the pattern of {wrong.map(({ label }) => label).join(', ')}.</Alert>}
        <FormSection
          title="Pattern" icon={Braces}
          description={`${number(pattern.used)} of ${plural(pattern.pages, 'page')} use this title`}
          action={
            canEdit &&
            !isStandard && (
              <Button variant="ghost" size="sm" icon={<RotateCcw size={15} />} onClick={() => form.set(type, pattern.defaults)}>
                Standard
              </Button>
            )
          }
        >
          <Select aria-label="Kind of page" value={type} options={patterns.map((entry) => ({ value: entry.type, label: entry.label }))} onChange={(e) => setType(e.target.value as SeoPatternType)} className="max-w-72" />
          <FormField form={form} name={`${type}.title`} label="Title" required hint="Text in [square brackets] is left out when its value is missing or the title would become too long.">
            {(f) => (
              <WithVariables names={pattern.variables} disabled={!canEdit || f.disabled} value={f.value} onChange={f.onChange}>
                {(props) => <Input {...props} maxLength={190} />}
              </WithVariables>
            )}
          </FormField>
          <FormField form={form} name={`${type}.description`} label="Description" required hint="If the record has no text yet, a simple sentence with its name is used.">
            {(f) => (
              <WithVariables names={pattern.variables} disabled={!canEdit || f.disabled} value={f.value} onChange={f.onChange}>
                {(props) => <Textarea {...props} rows={3} maxLength={320} />}
              </WithVariables>
            )}
          </FormField>
        </FormSection>
      </FormLayout>
      {canEdit && <SaveBar form={form} />}
    </Form>
  );
}

interface TextProps {
  value: string;
  disabled?: boolean;
  spellCheck: false;
  onChange: (e: { target: { value: string } }) => void;
  onSelect: (e: { currentTarget: { selectionStart: number | null } }) => void;
}

/** A text field with buttons that insert a variable where the cursor was. */
function WithVariables({ names, value, disabled, onChange, children }: { names: string[]; value: string; disabled?: boolean; onChange: (value: string) => void; children: (props: TextProps) => ReactNode }) {
  const [cursor, setCursor] = useState<number | null>(null);
  const insert = (name: string) => {
    const at = cursor ?? value.length;
    onChange(`${value.slice(0, at)}{${name}}${value.slice(at)}`);
    setCursor(at + name.length + 2);
  };
  return (
    <>
      {children({ value, disabled, spellCheck: false, onChange: (e) => onChange(e.target.value), onSelect: (e) => setCursor(e.currentTarget.selectionStart) })}
      {!disabled && (
        <div role="group" aria-label="Insert a value" className="mt-2 flex flex-wrap gap-1.5">
          {names.map((name) => (
            <button key={name} type="button" title={MEANING[name]} aria-label={`Insert ${name}: ${MEANING[name] ?? name}`} onClick={() => insert(name)} className="min-h-7 rounded-md border border-brand-200 bg-brand-50 px-2 font-mono text-xs text-brand-700 hover:border-brand-400">
              {`{${name}}`}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** Real pages of this kind with the pattern as it is typed, the one with the longest name last. */
function PatternPreview({ type, values }: { type: SeoPatternType; values: SeoPatternText }) {
  const { data, error } = usePreview<SeoPatternPreview[]>('/seo/patterns/preview', { type, ...values }, null);
  return (
    <FormSection title="Real pages with this pattern" icon={Files}>
      <div aria-live="polite">{error && <Alert tone="error">{error}</Alert>}</div>
      {!data && !error && <Skeleton className="h-40" />}
      {data?.length === 0 && <p className="text-sm">There is no visible page of this kind yet.</p>}
      {data?.map(({ name, path, title, title_px, description, description_px }) => (
        <div key={path} className={cn('rounded-xl border border-line p-3.5 font-[Arial,sans-serif]', error && 'opacity-50')}>
          <p className="line-clamp-1 text-xs break-all text-[#4d5156]">{readable(path)}</p>
          <p className="mt-1 text-lg leading-snug break-words text-[#1a0dab]">{title}</p>
          <p className="mt-1 text-sm leading-snug break-words text-[#4d5156]">{description}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-sans">
            <WidthMeter width={title_px} max={TITLE_MAX} short={0.25} />
            {description_px > DESCRIPTION_MAX && <TonePill tone="amber">Description is cut off</TonePill>}
          </div>
          <span className="sr-only">Page: {name}</span>
        </div>
      ))}
    </FormSection>
  );
}
