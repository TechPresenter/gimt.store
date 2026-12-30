'use client';

import { FormField, SwitchField } from '@/components/admin/kit/form';
import { NumberInput } from '@/components/admin/kit/inputs';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { number } from '@/lib/format';
import type { SeoIndexingSettings } from '@/types/seo';
import { RecordPanel } from '../../catalog/record-panel';

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  settings: SeoIndexingSettings;
  pages: number;
  onSaved: () => void;
}

export function SettingsPanel({ open, onClose, settings, pages, onSaved }: SettingsPanelProps) {
  const form = useAdminForm({
    initial: settings,
    save: (values) => adminApi.put<SeoIndexingSettings>('/seo/indexing/settings', values),
    savedMessage: 'Options saved',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  const perDay = Number(form.values.per_day) || 0;
  const days = perDay ? Math.ceil(pages / perDay) : 0;
  return (
    <RecordPanel resource="seo" open={open} onClose={onClose} form={form} title="Options of the check">
      <SwitchField form={form} name="is_on" label="Check some pages every day by itself" hint="Pages that were never checked come first, then those whose last check is longest ago." />
      <FormField
        form={form}
        name="per_day"
        label="Pages a day"
        required
        hint={`Up to 1,500. Google allows 2,000 questions a day in all, and some are kept for questions you ask yourself.${days ? ` With this number the ${number(pages)} pages take ${days === 1 ? 'one day' : `about ${number(days)} days`}.` : ''}`}
      >
        {(f) => <NumberInput {...f} unit="pages" />}
      </FormField>
    </RecordPanel>
  );
}
