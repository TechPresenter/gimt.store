'use client';

import { FormField, SwitchField } from '@/components/admin/kit/form';
import { NumberInput } from '@/components/admin/kit/inputs';
import { Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { SeoAuditSettings } from '@/types/seo';
import { RecordPanel } from '../../catalog/record-panel';

const PACE = [
  { value: '100', label: 'Fast (own server)' },
  { value: '200', label: 'Normal' },
  { value: '1000', label: 'Slow (small shared hosting)' },
];

export function SettingsPanel({ open, onClose, settings, onSaved }: { open: boolean; onClose: () => void; settings: SeoAuditSettings; onSaved: (settings: SeoAuditSettings) => void }) {
  const form = useAdminForm({
    initial: settings,
    save: (values) => adminApi.put<SeoAuditSettings>('/seo/audits/settings', values),
    savedMessage: 'Options saved',
    onSaved: (next) => {
      onSaved(next);
      onClose();
    },
  });
  const pace = PACE.some(({ value }) => value === String(settings.delay_ms)) ? PACE : [...PACE, { value: String(settings.delay_ms), label: `${settings.delay_ms} ms between pages` }];
  return (
    <RecordPanel resource="seo" open={open} onClose={onClose} form={form} title="Options of the check">
      <SwitchField form={form} name="weekly" label="Check once a week by itself" hint="Runs in the background at a quiet pace. You see the result here and in the overview." />
      <FormField form={form} name="max_pages" label="Read at most" required hint="Pages in one check, up to 5,000. A larger shop needs a larger number.">
        {(f) => <NumberInput {...f} unit="pages" />}
      </FormField>
      <FormField form={form} name="delay_ms" label="Speed" hint="A pause after every page keeps the shop quick for customers.">
        {(f) => <Select value={String(f.value)} disabled={f.disabled} options={pace} onChange={(e) => f.onChange(Number(e.target.value))} />}
      </FormField>
    </RecordPanel>
  );
}
