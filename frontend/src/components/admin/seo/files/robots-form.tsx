'use client';

import { Bot, CircleCheck, CircleX, FileDown, FlaskConical, ListPlus, Lock } from 'lucide-react';
import { useState } from 'react';
import { Form, FormField, FormLayout, FormSection, SaveBar } from '@/components/admin/kit/form';
import { RowsInput } from '@/components/admin/kit/inputs';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { Switch } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import type { SeoRobots, SeoRobotsRule, SeoRobotsTest } from '@/types/seo';
import { ShopLink, shown, useCanEditSeo } from '../shared';
import { usePreview } from './use-preview';

const BLANK: SeoRobotsRule = { agent: '*', type: 'disallow', path: '' };
const TYPES = [
  { value: 'disallow', label: 'may not open' },
  { value: 'allow', label: 'may open' },
];

export function RobotsForm({ robots }: { robots: SeoRobots }) {
  const canEdit = useCanEditSeo();
  const form = useAdminForm({
    initial: robots.settings,
    save: (values) => shown(adminApi.put<SeoRobots>('/seo/robots', values)),
    savedMessage: 'robots.txt saved',
  });
  const [agent, setAgent] = useState('Googlebot');
  const [path, setPath] = useState('/');
  // A row that is still empty would only bring an error message.
  const rules = form.values.rules.filter((rule) => rule.agent.trim() && rule.path.trim());
  const { data: test, error } = usePreview<SeoRobotsTest>(canEdit ? '/seo/robots/test' : null, { ...form.values, rules, agent, path }, null);
  const { blocked_bots } = form.values;

  return (
    <Form form={form}>
      <FormLayout
        aside={
          <>
            {canEdit && (
              <FormSection title="Try it out" icon={FlaskConical} description="Works with your changes before they are saved">
                <Field label="Robot">
                  <Input value={agent} list="seo-robots" maxLength={60} onChange={(e) => setAgent(e.target.value)} />
                </Field>
                <datalist id="seo-robots">
                  {['Googlebot', 'Bingbot', ...robots.bots.map((bot) => bot.name)].map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                <Field label="Address">
                  <Input value={path} maxLength={400} placeholder="/category/books-textbooks" onChange={(e) => setPath(e.target.value)} />
                </Field>
                <div aria-live="polite">
                  {error ? (
                    <Alert tone="error">{error}</Alert>
                  ) : (
                    test && (
                      <p className={cn('flex items-center gap-2 text-sm font-semibold', test.allowed ? 'text-mint' : 'text-rose')}>
                        {test.allowed ? <CircleCheck size={18} aria-hidden /> : <CircleX size={18} aria-hidden />} {test.agent} {test.allowed ? 'may open' : 'may not open'} {test.path}
                      </p>
                    )
                  )}
                </div>
              </FormSection>
            )}
            <FormSection title="The file" icon={FileDown} action={<ShopLink path="/robots.txt" className="text-[13px]" />}>
              <pre className="max-h-96 overflow-auto rounded-xl border border-line bg-soft p-3 text-[13px] leading-5 whitespace-pre-wrap text-ink-900">{test?.text ?? robots.text}</pre>
            </FormSection>
          </>
        }
      >
        <FormSection title="Always closed" icon={Lock} help="These parts belong to customers and staff. They cannot be changed, so the shop can never be opened or blocked by mistake.">
          <ul className="flex flex-wrap gap-2">
            {robots.fixed.disallow.map((rule) => (
              <li key={rule}>
                <TonePill tone="gray">
                  <Lock size={13} aria-hidden /> {rule}
                </TonePill>
              </li>
            ))}
          </ul>
        </FormSection>
        <fieldset disabled={!canEdit} className="grid min-w-0 gap-4">
          <FormSection title="AI assistants" icon={Bot} help="Switch a robot off to keep it away from the whole shop. Those that bring visitors show your products in their answers.">
            <ul className="grid gap-x-6 gap-y-4 md:grid-cols-2">
              {robots.bots.map(({ name, company, purpose, brings_visitors }) => (
                <li key={name}>
                  <Switch
                    label={
                      <span className="flex flex-wrap items-center gap-2">
                        {name} {brings_visitors && <TonePill tone="mint">Brings visitors</TonePill>}
                      </span>
                    }
                    hint={`${company}: ${purpose}`}
                    checked={!blocked_bots.includes(name)}
                    disabled={!canEdit || form.saving}
                    onChange={(on) => form.set('blocked_bots', on ? blocked_bots.filter((bot) => bot !== name) : [...blocked_bots, name])}
                  />
                </li>
              ))}
            </ul>
          </FormSection>
          <FormSection title="Own rules" icon={ListPlus} help="Rarely needed. Rules that would lock Google or Bing out of the shop are refused.">
            <FormField form={form} name="rules" label="Rules" hint="“*” stands for every robot, and in an address for any text: /category/*?sort= covers all sorted lists.">
              {({ value, onChange, disabled }) => (
                <RowsInput value={value} onChange={onChange} disabled={disabled || !canEdit} blank={BLANK} noun="rule" max={50}>
                  {(rule, update, i) => (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_9rem_2fr]">
                      <Input id={`rule-${i}-agent`} aria-label={`Robot of rule ${i + 1}`} placeholder="*" value={rule.agent} onChange={(e) => update({ ...rule, agent: e.target.value })} />
                      <Select id={`rule-${i}-type`} aria-label={`Kind of rule ${i + 1}`} options={TYPES} value={rule.type} onChange={(e) => update({ ...rule, type: e.target.value as SeoRobotsRule['type'] })} />
                      <Input id={`rule-${i}-path`} aria-label={`Address of rule ${i + 1}`} placeholder="/address" value={rule.path} className="max-sm:col-span-2" onChange={(e) => update({ ...rule, path: e.target.value })} />
                    </div>
                  )}
                </RowsInput>
              )}
            </FormField>
          </FormSection>
        </fieldset>
      </FormLayout>
      {canEdit && <SaveBar form={form} />}
    </Form>
  );
}
