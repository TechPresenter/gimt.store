'use client';

import { EntityMultiPicker } from '@/components/admin/kit/entity-picker';
import { Field } from '@/components/ui/field';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import type { TermType } from '@/types/api';

const TYPES: { type: TermType; label: string }[] = [
  { type: 'class', label: 'Classes' },
  { type: 'exam', label: 'Exams' },
  { type: 'subject', label: 'Subjects' },
  { type: 'course', label: 'Courses' },
  { type: 'board', label: 'Boards' },
  { type: 'language', label: 'Languages' },
];

interface TermFieldsProps {
  value: number[];
  onChange(value: number[]): void;
  disabled?: boolean;
}

/** One list of term ids, edited per type. */
export function TermFields({ value, onChange, disabled }: TermFieldsProps) {
  const options = useAdminOptions();
  return TYPES.map(({ type, label }) => {
    const ids = new Set(options.entities(type).map((term) => term.id));
    return (
      <Field key={type} label={label}>
        <EntityMultiPicker type={type} value={value.filter((id) => ids.has(id))} disabled={disabled} onChange={(chosen) => onChange([...value.filter((id) => !ids.has(id)), ...chosen])} />
      </Field>
    );
  });
}
