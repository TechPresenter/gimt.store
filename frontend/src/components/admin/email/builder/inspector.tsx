'use client';

import { ArrowLeft, CircleCheck, Copy, Trash2, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Segmented, SelectBox } from '@/components/admin/design/controls/parts';
import { Button, IconButton } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { fitColumns, isService, pathOf, withExamples } from '@/lib/admin/email/design';
import { mailIcon } from '@/lib/admin/email/icons';
import { useEmailSchema } from '@/lib/admin/email/schema';
import type { BlockSchema, MailBlock, MailDesign, MailPreview, MailUse, MailVariable, MailWarning } from '@/types/email';
import { useMailForm } from '../form/context';
import { MailForm } from '../form/mail-form';
import { MailTextField } from '../form/text-field';

// ── One block ───────────────────────────────────────────────
interface BlockInspectorProps {
  design: MailDesign;
  block: MailBlock;
  schema: BlockSchema;
  isNested: boolean;
  onChange: (change: (block: MailBlock) => MailBlock, key: string) => void;
  onClose: () => void;
  onCopy: () => void;
  onRemove: () => void;
  errors: Record<string, string>;
  warnings: MailWarning[];
}

const TABS = [{ value: 'content', label: 'Content' }, { value: 'style', label: 'Look' }] as const;

export function BlockInspector({ design, block, schema, isNested, onChange, onClose, onCopy, onRemove, errors, warnings }: BlockInspectorProps) {
  const { block_style: styleFields } = useEmailSchema();
  const { disabled, variables } = useMailForm();
  const [tab, setTab] = useState<'content' | 'style'>('content');
  const path = pathOf(design, block.id);
  const Glyph = mailIcon(schema.icon);
  const fields = schema.fields.filter((field) => (field.tab === 'style' ? 'style' : 'content') === tab);
  const own = warnings.filter((warning) => warning.block === block.id);
  const canDepend = !isNested && !schema.locked && variables.length > 0;
  // The footer draws its own frame.
  const hasStyle = schema.key !== 'footer';

  return (
    <>
      <header className="flex items-center gap-2 border-b border-line py-2.5 pr-3 pl-2">
        <IconButton size="sm" label="Back to the whole mail" icon={<ArrowLeft size={17} />} onClick={onClose} />
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Glyph size={17} /></span>
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink-900">{schema.label}</h2>
        {!disabled && !schema.locked && (
          <>
            <IconButton size="sm" label="Duplicate this block" icon={<Copy size={16} />} onClick={onCopy} />
            <IconButton size="sm" variant="danger" label="Delete this block" icon={<Trash2 size={16} />} onClick={onRemove} />
          </>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
        {hasStyle && <Segmented label="What to change" value={tab} onChange={setTab} options={TABS} className="mb-4" />}
        {own.map((warning) => (
          <p key={warning.message} className="mb-3 flex items-start gap-2 rounded-lg bg-amber-soft px-3 py-2 text-[13px] text-amber-ink">
            <TriangleAlert size={15} aria-hidden className="mt-0.5 shrink-0" /> {warning.message}
          </p>
        ))}
        {errors[path] && <p role="alert" className="mb-3 text-[13px] font-medium text-rose">{errors[path]}</p>}
        {!fields.length && tab === 'content' && <p className="rounded-xl bg-brand-50/60 px-3.5 py-3 text-[13px] text-ink-600">{schema.description}. This block fills itself, there is nothing to type.</p>}
        <div data-first>
          <MailForm key={`${block.id} ${tab}`} fields={fields} values={block.settings} path={`${path}.settings`} errors={errors} onChange={(key, value) => onChange((now) => (now.type === 'columns' ? fitColumns({ ...now, settings: { ...now.settings, [key]: value } }) : { ...now, settings: { ...now.settings, [key]: value } }), key)} />
        </div>
        {tab === 'content' && schema.key === 'columns' && <p className="mt-4 rounded-xl bg-brand-50/60 px-3.5 py-3 text-[13px] text-ink-600">Drag headings, texts, pictures or buttons into the columns. On phones the columns stand one below the other.</p>}
        {tab === 'style' && hasStyle && (
          <div className={cn(fields.length > 0 && 'mt-4 border-t border-line pt-4')}>
            <MailForm fields={styleFields} values={{ ...block.style }} path={`${path}.style`} errors={errors} onChange={(key, value) => onChange((now) => ({ ...now, style: { ...now.style, [key]: value } }), key)} />
          </div>
        )}
        {tab === 'content' && canDepend && (
          <div className="mt-5 border-t border-line pt-4">
            <ShowIf value={block.show_if} variables={variables} error={errors[`${path}.show_if`]} onChange={(value) => onChange((now) => ({ ...now, show_if: value }), 'show_if')} />
          </div>
        )}
      </div>
    </>
  );
}

function ShowIf({ value, variables, onChange, error }: { value: MailBlock['show_if']; variables: MailVariable[]; onChange: (value: MailBlock['show_if']) => void; error?: string }) {
  const { disabled } = useMailForm();
  // Values of the shop are the same in every mail.
  const useful = variables.filter((variable) => variable.group !== 'store');
  if (!useful.length) return null;
  return (
    <Field label="Show this block" hint={value ? undefined : 'For example only when the reader has a coupon.'} error={error}>
      <div className="grid gap-2">
        <SelectBox
          aria-label="Show this block"
          value={value ? `${value.is} ${value.variable}` : ''}
          disabled={disabled}
          onChange={(e) => {
            const [is, variable] = e.target.value.split(' ');
            onChange(variable && (is === 'filled' || is === 'empty') ? { variable, is } : null);
          }}
        >
          <option value="">Always</option>
          <optgroup label="Only when this is known">
            {useful.map((variable) => <option key={variable.name} value={`filled ${variable.name}`}>{variable.label} is known</option>)}
          </optgroup>
          <optgroup label="Only when this is missing">
            {useful.map((variable) => <option key={variable.name} value={`empty ${variable.name}`}>{variable.label} is missing</option>)}
          </optgroup>
        </SelectBox>
      </div>
    </Field>
  );
}

// ── The whole mail ──────────────────────────────────────────
interface MailInspectorProps {
  design: MailDesign;
  use: MailUse;
  onChange: (key: 'subject' | 'preheader', value: string) => void;
  errors: Record<string, string>;
  preview: MailPreview | null;
  sender: string;
  onSelect: (id: string) => void;
}

const HINTS = { subject: { good: 45, long: 60 }, preheader: { good: 90, long: 130 } };

function LengthHint({ text, kind }: { text: string; kind: keyof typeof HINTS }) {
  const { good, long } = HINTS[kind];
  const length = [...text].length;
  const [tone, words] = length === 0 ? ['bg-line', kind === 'subject' ? 'A mail needs a subject.' : 'Empty: mail programs show the first words of the mail instead.'] : length <= good ? ['bg-mint', 'Good: phones show all of it.'] : length <= long ? ['bg-star', 'Phones cut off the end. Say the important part first.'] : ['bg-rose', 'Too long: most readers see only the beginning.'];
  return (
    <div className="mt-1.5">
      <div aria-hidden className="h-1 overflow-hidden rounded-full bg-line"><div className={cn('h-full rounded-full transition-all', tone)} style={{ width: `${Math.min(100, (length / long) * 100)}%` }} /></div>
      <p className="mt-1 text-xs text-ink-500">{length > 0 && `${length} characters. `}{words}</p>
    </div>
  );
}

/** Shown while no block is selected: what readers see in their inbox, and what to look at before sending. */
export function MailInspector({ design, use, onChange, errors, preview, sender, onSelect }: MailInspectorProps) {
  const { variables } = useMailForm();
  const subject = withExamples(design.subject, variables);
  const preheader = withExamples(design.preheader, variables);
  const size = preview ? preview.bytes / preview.max_bytes : 0;
  return (
    <>
      <header className="border-b border-line px-4 py-3.5">
        <h2 className="text-[15px] font-semibold text-ink-900">The mail</h2>
      </header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4">
        <div data-path="design.subject">
          <MailTextField label="Subject" required value={design.subject} onChange={(value) => onChange('subject', value)} error={errors['design.subject']} max={200} />
          <LengthHint text={subject} kind="subject" />
        </div>
        <div data-path="design.preheader">
          <MailTextField label="Preview text" value={design.preheader} onChange={(value) => onChange('preheader', value)} error={errors['design.preheader']} max={200} multiline help="Stands next to the subject in the inbox." />
          <LengthHint text={preheader} kind="preheader" />
        </div>
        <section aria-label="In the inbox of a phone">
          <h3 className="text-[13px] font-semibold text-ink-900">In the inbox of a phone</h3>
          <div className="mt-2 flex gap-3 rounded-2xl border border-line bg-surface p-3 shadow-card">
            <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-on-brand">{sender.slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1 text-[13px] leading-snug">
              <span className="flex justify-between gap-2"><b className="truncate font-semibold text-ink-900">{sender}</b><span className="shrink-0 text-xs text-ink-500">10:24</span></span>
              <span className="block truncate text-ink-900">{preview?.subject || subject || 'No subject'}</span>
              <span className="block truncate text-ink-500">{preheader || preview?.text.replace(/\s+/g, ' ').slice(0, 90)}</span>
            </span>
          </div>
        </section>
        <section aria-label="Check">
          <h3 className="text-[13px] font-semibold text-ink-900">Check</h3>
          <ul className="mt-2 grid gap-2 text-[13px]">
            {preview?.warnings.map((warning) => (
              <li key={`${warning.block} ${warning.message}`} className="flex items-start gap-2 rounded-lg bg-amber-soft px-3 py-2 text-amber-ink">
                <TriangleAlert size={15} aria-hidden className="mt-0.5 shrink-0" />
                <span className="min-w-0 flex-1">{warning.message}</span>
                {warning.block && <button type="button" onClick={() => warning.block && onSelect(warning.block)} className="shrink-0 font-semibold underline underline-offset-2">Show</button>}
              </li>
            ))}
            {preview && size > 0.8 && <li className="rounded-lg bg-amber-soft px-3 py-2 text-amber-ink">{size > 1 ? 'This mail is too long: Gmail would hide its end. Remove some blocks or products.' : 'This mail is long. Gmail hides the end of longer ones.'}</li>}
            {preview && !preview.warnings.length && size <= 0.8 && <li className="flex items-center gap-2 text-mint-ink"><CircleCheck size={16} aria-hidden /> Nothing to complain about</li>}
            <li className="text-ink-500">{isService(use) ? 'This mail belongs to an order or account, so it needs no consent and has no unsubscribe link.' : 'Goes only to people who agreed to offers. The unsubscribe link is added by itself.'}</li>
          </ul>
        </section>
      </div>
    </>
  );
}

export const EmptyMail = ({ onAdd }: { onAdd: () => void }) => (
  <div className="mx-auto max-w-sm rounded-2xl border-2 border-dashed border-brand-300 bg-surface/70 px-6 py-14 text-center">
    <h2 className="text-lg text-ink-900">Your mail is empty</h2>
    <p className="mt-1.5 text-sm text-ink-500">Drag a block from the left into this place, or start with a heading.</p>
    <Button className="mt-4" onClick={onAdd}>Add a heading</Button>
  </div>
);
