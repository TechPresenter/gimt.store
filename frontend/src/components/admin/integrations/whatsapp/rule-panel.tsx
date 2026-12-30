'use client';

import { Plus, RefreshCw, Send, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { FormField, SwitchField, TextField } from '@/components/admin/kit/form';
import { NumberInput } from '@/components/admin/kit/inputs';
import { SlideOver, SlideOverForm } from '@/components/admin/kit/slide-over';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import type { WhatsAppParam, WhatsAppRule, WhatsAppTemplate } from '@/types/admin';
import { Facts } from '../../ops/shared';
import { CheckAnswer, useCheck } from '../parts';
import { countValues, sampleOf } from './names';

type Values = Pick<WhatsAppRule, 'is_active' | 'template' | 'language' | 'params' | 'delay_hours'>;

const MAX_VALUES = 20;
/** Choices of the lists that are not a template or a shop value. */
const BY_HAND = ' by hand';
const OWN_TEXT = ' own text';

interface RulePanelProps {
  open: boolean;
  onClose: () => void;
  rule: WhatsAppRule;
  isConnected: boolean;
  /** null = not loaded, or Snapkio does not answer. */
  templates: WhatsAppTemplate[] | null;
  onRefresh: () => void;
  onSaved: (rule: WhatsAppRule) => void;
}

const same = (a: Pick<WhatsAppTemplate, 'name' | 'language'>, b: Pick<Values, 'template' | 'language'>) => a.name === b.template && a.language === b.language;

/** As many rows as the template has numbers; added ones start with the values of our suggestion. */
const fitted = (params: WhatsAppParam[], count: number, rule: WhatsAppRule): WhatsAppParam[] =>
  Array.from({ length: count }, (_, i) => params[i] ?? { type: 'value', value: rule.suggestion.params[i] ?? rule.values[0]?.key ?? '' });

export function RulePanel(props: RulePanelProps) {
  return useAdmin().can('marketing', 'edit') ? <EditPanel {...props} /> : <ViewPanel {...props} />;
}

function ViewPanel({ open, onClose, rule, templates }: RulePanelProps) {
  return (
    <SlideOver open={open} onClose={onClose} title={rule.label} description={rule.help}>
      <div className="grid gap-5">
        <Facts
          rows={[
            ['Status', rule.is_active ? 'On' : 'Off'],
            ['Template', rule.template || 'None chosen'],
            ['Language', rule.language],
            ['Wait', rule.delay_hours && `${rule.delay_hours} hours`],
          ]}
        />
        <Preview text={templates?.find((template) => same(template, rule))?.body ?? rule.suggestion.text} rule={rule} params={rule.params} />
      </div>
    </SlideOver>
  );
}

function EditPanel({ open, onClose, rule, isConnected, templates, onRefresh, onSaved }: RulePanelProps) {
  const form = useAdminForm<Values, WhatsAppRule>({
    initial: { is_active: rule.is_active, template: rule.template, language: rule.language, params: rule.params, delay_hours: rule.delay_hours },
    save: (values) => adminApi.put<WhatsAppRule>(`/whatsapp/rules/${rule.event}`, values),
    savedMessage: `“${rule.label}” saved`,
    onSaved: (saved) => {
      onSaved(saved);
      onClose();
    },
  });
  const { values } = form;
  const chosen = templates?.find((template) => same(template, values));
  const [isTyped, setIsTyped] = useState(rule.template !== '' && !!templates && !chosen);
  const hasList = !!templates?.length;
  const text = chosen?.body ?? (values.template === rule.suggestion.name || !values.template ? rule.suggestion.text : null);
  // With the text of the template we know how many values it takes; otherwise staff add them.
  const needed = chosen?.body ? countValues(chosen.body) : null;
  const waits = !!chosen?.status && chosen.status.toUpperCase() !== 'APPROVED';

  function pick(key: string) {
    setIsTyped(key === BY_HAND);
    if (key === BY_HAND) return;
    const template = templates?.find((other) => `${other.name}|${other.language}` === key);
    form.patch({ template: template?.name ?? '', language: template?.language ?? rule.language, ...(template?.body && { params: fitted(values.params, countValues(template.body), rule) }) });
  }

  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title={rule.label} description={rule.help} wide>
      <SwitchField form={form} name="is_active" label="Send this message" />
      <div className="grid gap-4 border-t border-line pt-4">
        {hasList && (
          <Field
            label="Template"
            error={isTyped ? undefined : form.errors.template}
            aside={
              <Button variant="ghost" size="sm" className="-my-1.5" icon={<RefreshCw size={14} />} onClick={() => void adminApi.get('/whatsapp/templates', { query: { refresh: 1 } }).then(onRefresh, onRefresh)}>
                Load again
              </Button>
            }
          >
            <Select value={isTyped ? BY_HAND : chosen ? `${chosen.name}|${chosen.language}` : ''} onChange={(e) => pick(e.target.value)} disabled={form.saving}>
              <option value="">Choose a template</option>
              {templates.map(({ name, language, status }) => (
                <option key={`${name}|${language}`} value={`${name}|${language}`}>
                  {name} ({language}){status && status.toUpperCase() !== 'APPROVED' ? `, ${status.toLowerCase()}` : ''}
                </option>
              ))}
              <option value={BY_HAND}>Type the name myself</option>
            </Select>
          </Field>
        )}
        {(!hasList || isTyped) && (
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
            <TextField form={form} name="template" label="Name of the template" maxLength={190} autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder={rule.suggestion.name} hint={isConnected ? 'Exactly as it is called in Snapkio.' : 'Exactly as it is called in Snapkio. When Snapkio is connected you can pick it from a list.'} />
            <TextField form={form} name="language" label="Language" maxLength={15} autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="en" hint="en, en_US, hi …" />
          </div>
        )}
        {waits && <Alert tone="warning">Snapkio says this template is “{chosen.status?.toLowerCase()}”. WhatsApp only sends approved ones.</Alert>}
        {rule.delay_hours !== null && (
          <FormField form={form} name="delay_hours" label={rule.event === 'review_request' ? 'Send after the delivery' : 'Send after the last change of the cart'} required hint={values.delay_hours && values.delay_hours >= 48 ? `That is ${Math.round(values.delay_hours / 24)} days.` : 'From 1 hour to 720 hours (30 days).'}>
            {(f) => <NumberInput {...f} unit="hours" className="max-w-48" />}
          </FormField>
        )}
      </div>

      <div className="grid gap-5 border-t border-line pt-4 md:grid-cols-2">
        <Mapping rule={rule} params={values.params} errors={form.errors} needed={needed} disabled={form.saving} onChange={(params) => form.set('params', params)} />
        <Preview text={text} rule={rule} params={values.params} />
      </div>

      <TestSend rule={rule} values={values} isConnected={isConnected} />
      <Suggestion rule={rule} onUse={() => form.set('params', rule.suggestion.params.map((value) => ({ type: 'value', value })))} />
    </SlideOverForm>
  );
}

interface MappingProps {
  rule: WhatsAppRule;
  params: WhatsAppParam[];
  errors: Record<string, string>;
  /** How many values the template takes; null = unknown. */
  needed: number | null;
  disabled: boolean;
  onChange: (params: WhatsAppParam[]) => void;
}

/** Which value of the shop fills {{1}}, {{2}} … */
function Mapping({ rule, params, errors, needed, disabled, onChange }: MappingProps) {
  const update = (at: number, param: WhatsAppParam) => onChange(params.map((other, i) => (i === at ? param : other)));
  const mismatch = needed !== null && needed !== params.length;
  return (
    <section aria-label="Values">
      <h3 className="text-[13px] font-semibold text-ink-900">Values</h3>
      <p className="mt-0.5 mb-3 text-[13px] text-ink-500">What the store puts in place of the numbers in the template.</p>
      <ul className="grid gap-2.5">
        {params.map((param, i) => (
          <li key={i} className="flex items-start gap-2">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-field bg-brand-50 text-[13px] font-semibold text-brand-700">{`{{${i + 1}}}`}</span>
            <div className="grid min-w-0 flex-1 gap-2">
              <Select aria-label={`Value for number ${i + 1}`} value={param.type === 'text' ? OWN_TEXT : param.value} disabled={disabled} onChange={(e) => update(i, e.target.value === OWN_TEXT ? { type: 'text', value: '' } : { type: 'value', value: e.target.value })}>
                {rule.values.map(({ key, label }) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
                <option value={OWN_TEXT}>Always the same text …</option>
              </Select>
              {param.type === 'text' && <Input aria-label={`Text for number ${i + 1}`} maxLength={200} value={param.value} placeholder="Text for every customer" disabled={disabled} onChange={(e) => update(i, { type: 'text', value: e.target.value })} />}
              {errors[`params.${i}.value`] && <p className="text-[13px] font-medium text-rose">{errors[`params.${i}.value`]}</p>}
            </div>
            {needed === null && i === params.length - 1 && <IconButton variant="danger" className="mt-0.5" label={`Remove number ${i + 1}`} icon={<Trash2 size={16} />} disabled={disabled} onClick={() => onChange(params.slice(0, -1))} />}
          </li>
        ))}
      </ul>
      {!params.length && <p className="text-sm text-ink-500">This template has no numbers to fill.</p>}
      {mismatch ? (
        <Alert
          tone="warning"
          className="mt-3"
          action={
            <Button size="sm" variant="outline" onClick={() => onChange(fitted(params, needed, rule))}>
              Adjust
            </Button>
          }
        >
          The template takes {needed} values, here are {params.length}. WhatsApp would refuse the message.
        </Alert>
      ) : (
        needed === null &&
        params.length < MAX_VALUES && (
          <Button variant="ghost" size="sm" className="mt-2" icon={<Plus size={16} />} disabled={disabled} onClick={() => onChange(fitted(params, params.length + 1, rule))}>
            Add {`{{${params.length + 1}}}`}
          </Button>
        )
      )}
    </section>
  );
}

/** The message as it looks on a phone, with example values. */
function Preview({ text, rule, params }: { text: string | null; rule: WhatsAppRule; params: WhatsAppParam[] }) {
  return (
    <section aria-label="Preview" className="min-w-0">
      <h3 className="text-[13px] font-semibold text-ink-900">Preview</h3>
      <p className="mt-0.5 mb-3 text-[13px] text-ink-500">With example values.</p>
      <div className="rounded-xl bg-[#efe7dd] p-3">
        <div className="w-fit max-w-full rounded-lg rounded-tl-none bg-surface px-3 py-2 text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-[#111b21] shadow-card">
          {text === null ? 'Snapkio does not tell us the text of this template. Send yourself a test to see it.' : filled(text, (number) => sampleOf(params[number - 1], rule.values))}
        </div>
      </div>
    </section>
  );
}

/** Puts values into {{1}}, {{2}} …; numbers without a value stay visible in red. */
const filled = (text: string, valueOf: (number: number) => string): ReactNode[] =>
  text.split(/(\{\{\s*\d+\s*\}\})/).map((part, i) => {
    const number = Number(/^\{\{\s*(\d+)\s*\}\}$/.exec(part)?.[1] ?? 0);
    if (!number) return part;
    const value = valueOf(number);
    return (
      <b key={i} className={cn('font-semibold', !value && 'text-rose')}>
        {value || part}
      </b>
    );
  });

function TestSend({ rule, values, isConnected }: { rule: WhatsAppRule; values: Values; isConnected: boolean }) {
  const [phone, setPhone] = useState('');
  const test = useCheck();
  const send = () => void test.run('/whatsapp/test', { event: rule.event, template: values.template, language: values.language, params: values.params, phone });
  return (
    <section aria-label="Test" className="grid gap-3 border-t border-line pt-4">
      <Field label="Send a test to" hint={isConnected ? 'One real message with the example values, at the price of a normal one. It need not be saved first.' : 'Connect Snapkio first, then you can send yourself a test.'}>
        <div className="flex flex-wrap gap-2.5">
          <PhoneInput autoComplete="off" value={phone} disabled={!isConnected} className="max-w-72 min-w-56 flex-1" onChange={(e) => setPhone(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), phone && values.template && send())} />
          <Button variant="outline" className="min-h-11" icon={<Send size={16} />} loading={test.busy} disabled={!isConnected || !phone.trim() || !values.template} onClick={send}>
            Send test
          </Button>
        </div>
      </Field>
      <CheckAnswer result={test.result} />
    </section>
  );
}

/** Text the owner can submit as a template, with the variables in the order the store fills them. */
function Suggestion({ rule: { suggestion, values }, onUse }: { rule: WhatsAppRule; onUse: () => void }) {
  return (
    <section aria-label="Suggested template" className="relative rounded-xl border border-line bg-soft p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink-900">Suggested template</h3>
          <p className="mt-0.5 text-[13px] text-ink-500">Create a new template in Snapkio and copy these texts into it. Once it is approved, choose it above.</p>
        </div>
        <Button size="sm" variant="outline" onClick={onUse}>
          Use its values
        </Button>
      </div>
      <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[5.5rem_minmax(0,1fr)]">
        <dt className="pt-1 text-ink-500">Name</dt>
        <dd className="flex items-center gap-1">
          <code className="text-[13px] text-ink-900">{suggestion.name}</code>
          <CopyButton text={suggestion.name} />
        </dd>
        <dt className="pt-1 text-ink-500">Category</dt>
        <dd className="pt-1 text-ink-900">{suggestion.category}</dd>
        <dt className="pt-1 text-ink-500">Language</dt>
        <dd className="pt-1 text-ink-900">English ({suggestion.language})</dd>
      </dl>
      <div className="mt-3 rounded-lg border border-line bg-surface p-3">
        <p className="text-sm leading-relaxed whitespace-pre-line text-ink-900">{suggestion.text}</p>
        <CopyButton text={suggestion.text} label="Copy text" className="mt-2 -ml-2" />
      </div>
      <p className="mt-3 text-[13px] font-semibold text-ink-900">Examples Snapkio asks for</p>
      <ul className="mt-1 grid gap-0.5 text-[13px]">
        {suggestion.params.map((key, i) => {
          const value = values.find((other) => other.key === key);
          return (
            <li key={key} className="flex flex-wrap items-center gap-x-1.5">
              <code className="text-brand-700">{`{{${i + 1}}}`}</code> {value?.label}: <span className="break-all text-ink-900">{value?.sample}</span>
              {value && <CopyButton text={value.sample} className="min-h-6" />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
