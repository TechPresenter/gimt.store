'use client';

import { TextareaField, TextField } from '@/components/admin/kit/form';
import { SlideOverForm } from '@/components/admin/kit/slide-over';
import { FormDialog } from '@/components/admin/ops/shared';
import { RadioCards } from '@/components/ui/choice';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { SecurityIncident } from '@/types/security';

const PATH = '/security/incidents';
type Severity = SecurityIncident['severity'];

const SEVERITIES: { value: Severity; title: string; description: string }[] = [
  { value: 'low', title: 'Low', description: 'Worth knowing' },
  { value: 'medium', title: 'Medium', description: 'Somebody should look at it soon' },
  { value: 'high', title: 'High', description: 'Needs somebody now' },
];

interface PanelProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function IncidentPanel({ open, onClose, onSaved }: PanelProps) {
  const form = useAdminForm<{ title: string; text: string; severity: Severity }, SecurityIncident>({
    initial: { title: '', text: '', severity: 'medium' },
    save: ({ text, ...values }) => adminApi.post<SecurityIncident>(PATH, { ...values, text: text.trim() || null }),
    savedMessage: 'Incident added',
    check: ({ title }): Record<string, string> => (title.trim() ? {} : { title: 'Say in a few words what happened.' }),
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title="Add an incident" saveLabel="Add incident">
      <TextField form={form} name="title" label="What happened" required maxLength={190} autoComplete="off" placeholder="Laptop of the office was stolen" data-autofocus />
      <TextareaField form={form} name="text" label="Details" max={1000} rows={5} />
      <RadioCards legend="How serious" className="gap-2" options={SEVERITIES} value={form.values.severity} onChange={(severity) => form.set('severity', severity)} />
    </SlideOverForm>
  );
}

export function ResolveDialog({ incident, open, onClose, onSaved }: PanelProps & { incident: SecurityIncident }) {
  const form = useAdminForm<{ note: string }, SecurityIncident>({
    initial: { note: incident.note ?? '' },
    save: ({ note }) => adminApi.patch<SecurityIncident>(`${PATH}/${incident.id}`, { state: 'resolved', note: note.trim() || null }),
    savedMessage: 'Incident resolved',
    warnUnsaved: false,
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <FormDialog open={open} onClose={onClose} form={form} title={`Resolve “${incident.title}”?`} saveLabel="Mark as resolved">
      <TextareaField form={form} name="note" label="What was done" max={1000} rows={3} data-autofocus />
    </FormDialog>
  );
}
