'use client';

import { ArrowLeft, CircleCheck, Copy, Eye, LayoutTemplate, Pencil, Trash2, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { InlineField, NumberBox, SelectBox } from '@/components/admin/design/controls/parts';
import { StringsField } from '@/components/admin/design/controls/strings-field';
import { Button, IconButton } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { variablesFor, withExamples } from '@/lib/admin/email/design';
import { allSteps, longestWait, spanText, stepText, type Problems, type Spot } from '@/lib/admin/email/flow';
import { mailIcon } from '@/lib/admin/email/icons';
import { useEmailSchema } from '@/lib/admin/email/schema';
import type { FlowDoc, FlowStep, MailUse, RuleSet, TriggerSchema, TriggerType } from '@/types/email';
import { StarterDialog, Thumbnail } from '../builder/starters';
import { MailFormProvider } from '../form/context';
import { MailForm } from '../form/mail-form';
import { TagsPicker, WhatsAppTemplatePicker } from '../form/pickers';
import { RulesEditor } from '../form/rules-editor';

interface FlowInspectorProps {
  doc: FlowDoc;
  description: string | null;
  trigger: TriggerSchema;
  selected: FlowStep | 'trigger' | null;
  problems: Problems;
  readOnly: boolean;
  /** People have come in, so the start cannot become another one. */
  isTriggerFixed: boolean;
  onSelect: (spot: Spot | null) => void;
  onChange: (change: (doc: FlowDoc) => FlowDoc, spot: Spot, key?: string) => void;
  onStep: (id: string, change: (step: FlowStep) => FlowStep, key?: string) => void;
  onCopy: (id: string) => void;
  onRemove: (id: string) => void;
  onEditMail: (id: string) => void;
}

export function FlowInspector(props: FlowInspectorProps) {
  const { doc, trigger, selected, readOnly } = props;
  const schema = useEmailSchema();
  // Only texts that people read can hold values of the person, not a tag or the start of a coupon code.
  const hasTexts = selected !== null && selected !== 'trigger' && (selected.type === 'notify' || selected.type === 'whatsapp');
  const variables = hasTexts ? variablesFor(schema, { type: 'flow', key: doc.trigger.type, is_service: false }) : undefined;
  return (
    <MailFormProvider variables={variables} disabled={readOnly} canMakeCoupons={trigger.groups.includes('coupon')}>
      {selected === null ? <PlanPanel {...props} /> : selected === 'trigger' ? <StartPanel {...props} /> : <StepPanel key={selected.id} {...props} step={selected} />}
    </MailFormProvider>
  );
}

const Panel = ({ icon, title, onBack, actions, children }: { icon?: ReactNode; title: string; onBack?: () => void; actions?: ReactNode; children: ReactNode }) => (
  <>
    <header className="flex min-h-13 items-center gap-2 border-b border-line py-2 pr-3 pl-2">
      {onBack && <IconButton size="sm" label="Back to the whole flow" icon={<ArrowLeft size={17} />} onClick={onBack} />}
      {icon && <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">{icon}</span>}
      <h2 className={cn('min-w-0 flex-1 truncate text-[15px] font-semibold text-ink-900', !onBack && 'pl-2')}>{title}</h2>
      {actions}
    </header>
    <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto overscroll-contain px-4 py-4">{children}</div>
  </>
);

/** Nothing is chosen: the flow as a whole, and what is still missing. */
function PlanPanel({ doc, description, problems, onSelect }: FlowInspectorProps) {
  const schema = useEmailSchema();
  const steps = allSteps(doc.steps);
  const mails = steps.filter((step) => step.type === 'email').length;
  const minutes = longestWait(doc.steps);
  const open = Object.entries(problems).flatMap(([spot, messages]) => Object.values(messages).map((message) => ({ spot, message })));
  const nameOf = (spot: Spot) => {
    const step = steps.find((item) => item.id === spot);
    return step ? `${schema.steps.find((item) => item.key === step.type)?.label}${stepText(step, schema) ? `: ${stepText(step, schema)}` : ''}` : spot === 'plan' ? 'The flow' : 'Start of the flow';
  };
  return (
    <Panel title="The flow">
      {description && <p className="text-sm">{description}</p>}
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[['Steps', steps.length], ['Mails', mails], ['Takes', minutes ? spanText(minutes) : '–']].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end rounded-xl bg-brand-50/70 px-1.5 py-2.5">
            <dt className="text-xs text-ink-500">{label}</dt>
            <dd className="text-[15px] leading-tight font-bold text-ink-900">{value}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h3 className="text-sm font-semibold text-ink-900">Check</h3>
        {open.length ? (
          <ul className="mt-2 grid gap-2">
            {open.map(({ spot, message }) => (
              <li key={`${spot} ${message}`}>
                <button type="button" onClick={() => onSelect(steps.some((step) => step.id === spot) ? spot : spot === 'plan' ? null : 'trigger')} className="flex w-full items-start gap-2 rounded-xl bg-rose-soft px-3 py-2 text-left text-[13px] text-rose-ink hover:underline">
                  <TriangleAlert size={15} aria-hidden className="mt-0.5 shrink-0" />
                  <span className="min-w-0"><span className="block truncate font-semibold">{nameOf(spot)}</span>{message}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1.5 flex items-center gap-2 text-[13px] text-mint-ink"><CircleCheck size={16} aria-hidden /> The plan is complete</p>
        )}
      </section>
      <section className="text-[13px] leading-relaxed text-ink-600">
        <h3 className="text-sm font-semibold text-ink-900">How it works</h3>
        <ul className="mt-1.5 grid list-disc gap-1.5 pl-4 marker:text-brand-600">
          <li>Click a card to change it. The plus between two cards adds a step.</li>
          <li>Drag a card to another place, or use its menu with the three dots.</li>
          <li>After a condition both ways meet again and go on with the step below.</li>
          <li>The test run shows what would happen, without sending anything.</li>
        </ul>
      </section>
    </Panel>
  );
}

function StartPanel({ doc, trigger, problems, isTriggerFixed, readOnly, onSelect, onChange }: FlowInspectorProps) {
  const schema = useEmailSchema();
  const Glyph = mailIcon(trigger.icon);
  const goals = schema.goals.filter((goal) => !goal.needs.length || goal.needs.some((need) => trigger.groups.includes(need)));
  const entry = (values: Partial<FlowDoc['entry']>, key?: string) => onChange((now) => ({ ...now, entry: { ...now.entry, ...values } }), 'entry', key);

  function changeTrigger(type: TriggerType) {
    const next = schema.triggers.find((item) => item.key === type);
    if (!next) return;
    onChange((now) => ({ ...now, trigger: { type, settings: Object.fromEntries(next.fields.map((field) => [field.key, field.default])) }, goal: schema.goals.some((goal) => goal.value === now.goal && (!goal.needs.length || goal.needs.some((need) => next.groups.includes(need)))) ? now.goal : 'none' }), 'trigger');
  }

  return (
    <Panel title="Start of the flow" icon={<Glyph size={17} />} onBack={() => onSelect(null)}>
      <Field label="Starts when" hint={isTriggerFixed ? 'People have come in already, so this stays. Duplicate the flow to try another start.' : trigger.description}>
        <SelectBox value={trigger.key} disabled={readOnly || isTriggerFixed} onChange={(e) => changeTrigger(e.target.value as TriggerType)}>
          {schema.triggers.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </SelectBox>
      </Field>
      {trigger.fields.length > 0 && <MailForm fields={trigger.fields} values={doc.trigger.settings} path="settings" errors={problems.trigger ?? {}} onChange={(key, value) => onChange((now) => ({ ...now, trigger: { ...now.trigger, settings: { ...now.trigger.settings, [key]: value } } }), 'trigger', key)} />}
      <div className="grid gap-3 border-t border-line pt-5">
        <Field label="How often can the same person come in?" error={problems.entry?.limit}>
          <SelectBox value={doc.entry.limit} disabled={readOnly} onChange={(e) => entry({ limit: e.target.value as FlowDoc['entry']['limit'] })}>
            {schema.entry_limits.map((limit) => <option key={limit.value} value={limit.value}>{limit.label}</option>)}
          </SelectBox>
        </Field>
        {doc.entry.limit === 'days' && (
          <InlineField label="Again after" error={problems.entry?.days}>
            <NumberBox label="Again after" value={doc.entry.days} min={1} max={730} unit="days" disabled={readOnly} onChange={(days) => days && entry({ days }, 'days')} className="w-32" />
          </InlineField>
        )}
      </div>
      <section className="border-t border-line pt-5">
        <h3 className="mb-2 text-sm font-semibold text-ink-900">Who may come in?</h3>
        <RulesEditor value={doc.entry.rules} onChange={(rules: RuleSet, key) => entry({ rules }, key)} groups={trigger.groups} path="rules" errors={problems.entry ?? {}} empty="Everybody. Add a condition to let in only some people, for example customers with two orders or more." />
      </section>
      <div className="border-t border-line pt-5">
        <Field label="Goal" error={problems.goal?.step} hint="Whoever reaches it leaves at once and gets no further mails. A cart reminder should end when the customer orders.">
          <SelectBox value={doc.goal} disabled={readOnly} onChange={(e) => onChange((now) => ({ ...now, goal: e.target.value as FlowDoc['goal'] }), 'goal')}>
            {goals.map((goal) => <option key={goal.value} value={goal.value}>{goal.label}</option>)}
          </SelectBox>
        </Field>
      </div>
    </Panel>
  );
}

function StepPanel({ doc, trigger, step, problems, readOnly, onSelect, onStep, onCopy, onRemove, onEditMail }: FlowInspectorProps & { step: FlowStep }) {
  const schema = useEmailSchema();
  const own = schema.steps.find((item) => item.key === step.type);
  const Glyph = mailIcon(own?.icon ?? '');
  const errors = problems[step.id] ?? {};
  const set = (key: string, value: unknown) => onStep(step.id, (now) => ({ ...now, settings: { ...now.settings, [key]: value } }) as FlowStep, key);
  // Mails, templates and texts with values have forms of their own below.
  const fields = own?.fields.filter((field) => field.type !== 'design' && field.type !== 'whatsapp_template' && step.type !== 'whatsapp' && step.type !== 'tag' && (field.key !== 'purpose' || trigger.service)) ?? [];
  return (
    <Panel
      title={own?.label ?? ''}
      icon={<Glyph size={17} />}
      onBack={() => onSelect(null)}
      actions={
        !readOnly && (
          <>
            <IconButton size="sm" label="Duplicate this step" icon={<Copy size={16} />} onClick={() => onCopy(step.id)} />
            <IconButton size="sm" variant="danger" label="Delete this step" icon={<Trash2 size={16} />} onClick={() => onRemove(step.id)} />
          </>
        )
      }
    >
      {errors.step && <p role="alert" className="text-[13px] font-medium text-rose-ink">{errors.step}</p>}
      {step.type === 'email' && <MailOfStep doc={doc} step={step} errors={errors} readOnly={readOnly} onStep={onStep} onEditMail={onEditMail} />}
      {step.type === 'condition' && <p className="-mb-2 text-[13px] text-ink-600">Asked at the moment the person arrives here. Whoever fits goes the way “Yes”, all others the way “No”.</p>}
      {fields.length > 0 && <MailForm fields={fields} values={{ ...step.settings }} path="settings" errors={errors} groups={trigger.groups} onChange={set} />}
      {step.type === 'tag' && (
        <Field label="Tag" required error={errors['settings.tag']} hint="A short word such as “reader”. Campaigns and conditions can ask for it later.">
          <TagsPicker single label="Tag" value={step.settings.tag ? [step.settings.tag] : []} onChange={([tag]) => set('tag', tag ?? '')} />
        </Field>
      )}
      {step.type === 'whatsapp' && (
        <>
          <Field label="Template" required error={errors['settings.template']} hint="Only templates that Snapkio has approved can be sent.">
            <WhatsAppTemplatePicker label="Template" value={step.settings.template} language={step.settings.language} onChange={(template, language) => onStep(step.id, (now) => (now.type === 'whatsapp' ? { ...now, settings: { ...now.settings, template, language } } : now))} />
          </Field>
          <StringsField label="Values for {{1}}, {{2}} …" help="In the order of the template. {{first_name|there}} puts in the name." value={step.settings.values} onChange={(values) => set('values', values)} max={10} error={errors['settings.values']} rowErrors={Object.fromEntries(Object.entries(errors).filter(([key]) => key.startsWith('settings.values.')).map(([key, message]) => [key.slice('settings.values.'.length), message]))} />
        </>
      )}
      {step.type === 'coupon' && <p className="rounded-xl bg-brand-50/60 px-3.5 py-3 text-[13px] text-ink-600">Every person gets a code of their own. Show it in a later mail with the block “Coupon” and the choice “The personal coupon of this flow”.</p>}
      {step.type === 'stop' && <p className="text-[13px] text-ink-600">People who arrive here leave the flow. Steps below a condition are not reached from this way.</p>}
    </Panel>
  );
}

function MailOfStep({ doc, step, errors, readOnly, onStep, onEditMail }: Pick<FlowInspectorProps, 'doc' | 'readOnly' | 'onStep' | 'onEditMail'> & { step: Extract<FlowStep, { type: 'email' }>; errors: Record<string, string> }) {
  const schema = useEmailSchema();
  const [isChoosing, setChoosing] = useState(false);
  const { design, purpose } = step.settings;
  const use: MailUse = { type: 'flow', key: doc.trigger.type, is_service: purpose === 'service' };
  const problem = Object.entries(errors).find(([key]) => key.startsWith('settings.design'))?.[1];
  const others = allSteps(doc.steps).filter((other): other is Extract<FlowStep, { type: 'email' }> => other.type === 'email' && other.id !== step.id && other.settings.design.blocks.length > 0);
  const isEmpty = !design.blocks.length;
  return (
    <section>
      {isEmpty ? (
        <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-brand-300 px-4 py-7 text-center">
          <p className="text-sm text-ink-600">This mail has no content yet.</p>
          {!readOnly && <Button icon={<LayoutTemplate size={17} />} onClick={() => setChoosing(true)}>Choose a design</Button>}
        </div>
      ) : (
        <>
          <button type="button" onClick={() => onEditMail(step.id)} className="group relative block h-64 w-full overflow-hidden rounded-2xl border border-line bg-panel hover:border-brand-500">
            <Thumbnail design={design} use={use} />
            <span className="absolute inset-0 flex items-end justify-center bg-linear-to-t from-ink-950/35 to-transparent to-45% pb-4">
              <span className="flex items-center gap-2 rounded-xl bg-surface px-4 py-2 text-sm font-semibold text-brand-700 shadow-lift group-hover:bg-brand-600 group-hover:text-on-brand">{readOnly ? <><Eye size={16} aria-hidden /> Look at the mail</> : <><Pencil size={16} aria-hidden /> Edit the mail</>}</span>
            </span>
          </button>
          <p className="mt-2.5 text-sm font-semibold text-ink-900">{withExamples(design.subject, schema.variables) || <span className="text-rose-ink">No subject yet</span>}</p>
          {design.preheader && <p className="text-[13px] text-ink-500">{withExamples(design.preheader, schema.variables)}</p>}
          {!readOnly && <button type="button" onClick={() => setChoosing(true)} className="mt-1.5 text-[13px] font-semibold text-brand-700 hover:underline">Start again with another design</button>}
        </>
      )}
      {problem && <p role="alert" className="mt-2 text-[13px] font-medium text-rose-ink">{problem}</p>}
      <StarterDialog
        open={isChoosing}
        onClose={() => setChoosing(false)}
        use={use}
        own={others.map((other) => ({ name: withExamples(other.settings.design.subject, schema.variables) || 'Mail without subject', design: other.settings.design }))}
        onPick={(beginning) => {
          setChoosing(false);
          onStep(step.id, (now) => (now.type === 'email' ? { ...now, settings: { ...now.settings, design: beginning.design } } : now));
          onEditMail(step.id);
        }}
      />
    </section>
  );
}
