'use client';

import { SelectField, TextField } from '@/components/admin/kit/form';
import { SlideOverForm } from '@/components/admin/kit/slide-over';
import { RadioCards } from '@/components/ui/choice';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { AddressRule, AddressRules } from '@/types/security';

type RuleType = AddressRule['type'];
interface Values {
  type: RuleType;
  range: string;
  note: string;
  /** '' = until removed */
  hours: string;
}

const TYPES: { value: RuleType; title: string; description: string }[] = [
  { value: 'block', title: 'Block', description: 'Cannot open the panel and cannot send anything in the shop: no order, no sign-up, no message.' },
  { value: 'allow', title: 'Allow', description: 'Can open the panel while only allowed addresses may.' },
];
const HOURS = [
  { value: '1', label: '1 hour' },
  { value: '24', label: '1 day' },
  { value: '168', label: '7 days' },
  { value: '', label: 'Until removed' },
];
/** Many addresses belong to somebody else after some days, so a block does not stay for ever unless somebody wants it. */
const USUAL_HOURS: Record<RuleType, string> = { block: '168', allow: '' };

interface RulePanelProps {
  open: boolean;
  onClose: () => void;
  start: { type: RuleType; range: string };
  onSaved: (rules: AddressRules) => void;
}

export function RulePanel({ open, onClose, start, onSaved }: RulePanelProps) {
  const form = useAdminForm<Values, AddressRules>({
    initial: { ...start, note: '', hours: USUAL_HOURS[start.type] },
    save: ({ hours, note, ...rule }) => adminApi.post<AddressRules>('/security/addresses', { ...rule, range: rule.range.trim(), note: note.trim() || null, hours: hours ? Number(hours) : null }),
    savedMessage: 'Rule added',
    check: ({ range }): Record<string, string> => (range.trim() ? {} : { range: 'Enter an address.' }),
    onSaved: (rules) => {
      onSaved(rules);
      onClose();
    },
  });
  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title="Add a rule" saveLabel={form.values.type === 'block' ? 'Block address' : 'Allow address'}>
      <RadioCards legend="Rule" className="gap-2" options={TYPES} value={form.values.type} onChange={(type) => form.patch({ type, hours: USUAL_HOURS[type] })} />
      <TextField form={form} name="range" label="Address or range" required autoComplete="off" spellCheck={false} placeholder="203.0.113.7" hint="A range is written like 203.0.113.0/24." data-autofocus={!start.range || undefined} />
      <SelectField form={form} name="hours" label="For how long" options={HOURS} />
      <TextField form={form} name="note" label="Note" maxLength={160} autoComplete="off" placeholder={form.values.type === 'block' ? 'Why it is blocked' : 'Office, home of …'} />
    </SlideOverForm>
  );
}
