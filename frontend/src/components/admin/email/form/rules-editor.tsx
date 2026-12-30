'use client';

import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Flyout, NumberBox, Segmented, SelectBox } from '@/components/admin/design/controls/parts';
import { SearchList } from '@/components/admin/design/controls/search-list';
import { TagsInput } from '@/components/admin/kit/inputs';
import { IconButton } from '@/components/ui/button';
import { useEmailSchema } from '@/lib/admin/email/schema';
import type { ConditionSchema, Rule, RuleSet, VariableGroup } from '@/types/email';
import { useMailForm } from './context';
import { CategoriesPicker, ProductsPicker, StatesPicker, TagsPicker, TermsPicker } from './pickers';

interface RulesEditorProps {
  value: RuleSet;
  onChange: (rules: RuleSet, key?: string) => void;
  /** Groups of the trigger inside a flow; null for audiences. */
  groups: VariableGroup[] | null;
  /** Path of the RuleSet in the errors of the server, e.g. "doc.entry.rules". */
  path: string;
  errors: Record<string, string>;
  /** Shown while there is no condition. */
  empty: string;
  max?: number;
}

const MAX_RULES = 20;
export const EVERYBODY: RuleSet = { match: 'all', rules: [] };

/** Conditions in the order of a sentence: what, how, how much. */
export function RulesEditor({ value, onChange, groups, path, errors, empty }: RulesEditorProps) {
  const { conditions } = useEmailSchema();
  const { disabled } = useMailForm();
  const usable = conditions.filter((condition) => (groups ? !condition.needs.length || condition.needs.some((need) => groups.includes(need)) : !condition.flow_only));
  const { rules } = value;
  const update = (index: number, rule: Rule) => onChange({ ...value, rules: rules.with(index, rule) }, `${path}.${index}`);

  function add(key: string) {
    const condition = conditions.find((item) => item.key === key);
    if (condition) onChange({ ...value, rules: [...rules, { rule: key, op: String(condition.operators[0]?.value), value: structuredClone(condition.value?.default ?? null) }] });
  }

  return (
    <div className="grid grid-cols-1 gap-2.5">
      {rules.length > 1 && <Segmented label="Which conditions must be met" value={value.match} disabled={disabled} onChange={(match) => onChange({ ...value, match })} options={[{ value: 'all', label: 'All of these are true' }, { value: 'any', label: 'At least one is true' }]} />}
      {rules.map((rule, index) => (
        // Conditions have no identity; their fields are controlled, so the position is a safe key.
        <RuleCard
          key={index}
          rule={rule}
          condition={conditions.find((condition) => condition.key === rule.rule)}
          onChange={(next) => update(index, next)}
          onRemove={() => onChange({ ...value, rules: rules.toSpliced(index, 1) })}
          error={Object.entries(errors).find(([key]) => key.startsWith(`${path}.rules.${index}.`) || key === `${path}.rules.${index}`)?.[1]}
        />
      ))}
      {!rules.length && <p className="rounded-xl bg-brand-50/60 px-3.5 py-3 text-[13px] text-ink-600">{empty}</p>}
      {errors[`${path}.rules`] && <p role="alert" className="text-[13px] font-medium text-rose">{errors[`${path}.rules`]}</p>}
      {!disabled && rules.length < MAX_RULES && (
        <Flyout
          label="Add a condition"
          panelClass="w-80"
          triggerClass="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-300 px-3 text-[13px] font-semibold text-brand-700 transition-colors hover:border-brand-500 hover:bg-brand-50"
          trigger={<><Plus size={16} aria-hidden /> Add a condition</>}
        >
          {(close) => (
            <ConditionList
              conditions={usable}
              onPick={(key) => {
                add(key);
                close();
              }}
            />
          )}
        </Flyout>
      )}
    </div>
  );
}

function ConditionList({ conditions, onPick }: { conditions: ConditionSchema[]; onPick: (key: string) => void }) {
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = conditions.filter((condition) => words.every((word) => `${condition.label} ${condition.group}`.toLowerCase().includes(word)));
  // Entries of one group must stand together, because the list writes a heading at every change.
  const groups = [...new Set(found.map((condition) => condition.group))];
  return <SearchList label="Conditions" query={query} onQuery={setQuery} placeholder="Search a condition" empty="Nothing found." entries={groups.flatMap((group) => found.filter((condition) => condition.group === group)).map((condition) => ({ key: condition.key, group: condition.group, content: condition.label }))} onPick={onPick} />;
}

function RuleCard({ rule, condition, onChange, onRemove, error }: { rule: Rule; condition: ConditionSchema | undefined; onChange: (rule: Rule) => void; onRemove: () => void; error?: string }) {
  const { disabled } = useMailForm();
  if (!condition) return null;
  const isShort = condition.value?.type === 'number';
  return (
    <div role="group" aria-label={condition.label} className="rounded-xl border border-line bg-surface px-3 pt-1.5 pb-3">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink-900">{condition.label}</span>
        {!disabled && <IconButton size="sm" label={`Remove: ${condition.label}`} icon={<X size={15} />} onClick={onRemove} className="-mr-1.5" />}
      </div>
      <div className={isShort ? 'grid grid-cols-[1fr_7rem] gap-2' : 'grid grid-cols-1 gap-2'}>
        {condition.value === null && condition.operators.length === 2 ? (
          <Segmented label={condition.label} value={rule.op} disabled={disabled} onChange={(op) => onChange({ ...rule, op })} options={condition.operators.map((operator) => ({ value: String(operator.value), label: operator.label }))} />
        ) : (
          <SelectBox aria-label={`${condition.label}: how`} value={rule.op} disabled={disabled} onChange={(e) => onChange({ ...rule, op: e.target.value })}>
            {condition.operators.map((operator) => (
              <option key={operator.value} value={operator.value}>
                {operator.label}
              </option>
            ))}
          </SelectBox>
        )}
        {condition.value && <RuleValue condition={condition} field={condition.value} value={rule.value} onChange={(next) => onChange({ ...rule, value: next })} />}
      </div>
      {error && <p role="alert" className="mt-1.5 text-[13px] font-medium text-rose">{error}</p>}
      {condition.help && <p className="mt-1.5 text-xs text-ink-500">{condition.help}</p>}
    </div>
  );
}

const texts = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
const ids = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number') : []);

function RuleValue({ condition, field, value, onChange }: { condition: ConditionSchema; field: NonNullable<ConditionSchema['value']>; value: unknown; onChange: (value: unknown) => void }) {
  const { disabled } = useMailForm();
  const { label } = condition;
  switch (field.type) {
    case 'number':
      return <NumberBox label={label} value={typeof value === 'number' ? value : null} onChange={(next) => onChange(next ?? field.min ?? 0)} min={field.min ?? 0} max={field.max ?? 1_000_000} unit={field.unit} disabled={disabled} className="[&_input]:h-9" />;
    case 'states':
      return <StatesPicker label={label} value={texts(value)} onChange={onChange} />;
    case 'tags':
      return <TagsPicker label={label} value={texts(value)} onChange={onChange} />;
    case 'categories':
      return <CategoriesPicker label={label} value={ids(value)} onChange={onChange} />;
    case 'terms':
      return <TermsPicker label={label} value={ids(value)} onChange={onChange} />;
    case 'products':
      return <ProductsPicker label={label} value={ids(value)} onChange={onChange} max={field.max} />;
    default:
      return (
        <>
          <TagsInput label={label} value={texts(value)} onChange={onChange} disabled={disabled} />
          {field.help && <p className="text-xs text-ink-500">{field.help}</p>}
        </>
      );
  }
}
