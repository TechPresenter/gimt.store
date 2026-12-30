'use client';

import { History } from 'lucide-react';
import { useState } from 'react';
import { Loaded } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Modal } from '@/components/ui/overlay';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { withExamples } from '@/lib/admin/email/design';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import type { MailTemplate, MailTemplateVersion } from '@/types/email';
import { MailFrame } from '../builder/frame';
import { usePreview } from '../builder/use-preview';

interface VersionsDialogProps {
  open: boolean;
  onClose: () => void;
  template: MailTemplate;
  mayEdit: boolean;
  onRestored: (template: MailTemplate) => void;
}

export const VersionsDialog = ({ open, ...props }: VersionsDialogProps) => (
  <Modal open={open} onClose={props.onClose} title="Earlier versions" description={`Every time “${props.template.label}” is saved, a version is kept. The last 30 are here.`} size="xl">
    <Versions {...props} />
  </Modal>
);

function Versions({ template, mayEdit, onRestored, onClose }: Omit<VersionsDialogProps, 'open'>) {
  const versions = useAdminData<MailTemplateVersion[]>(`/email/templates/${template.key}/versions`);
  return (
    <Loaded of={versions} skeleton={<Skeleton className="h-96 rounded-xl" />}>
      {(list) => (list.length ? <Choice list={list} template={template} mayEdit={mayEdit} onRestored={onRestored} onClose={onClose} /> : <EmptyState compact icon={<History />} title="No versions yet" text="They are kept from the first time you save this mail." />)}
    </Loaded>
  );
}

function Choice({ list, template, mayEdit, onRestored, onClose }: Omit<VersionsDialogProps, 'open'> & { list: MailTemplateVersion[] }) {
  const { variables } = useEmailSchema();
  const toast = useToast();
  const [chosen, setChosen] = useState(list[0]);
  const [busy, setBusy] = useState(false);
  const { preview, error } = usePreview(chosen ? { design: chosen.design, use: { type: 'template', key: template.key } } : null);

  async function restore() {
    if (!chosen) return;
    setBusy(true);
    try {
      onRestored(await adminApi.post<MailTemplate>(`/email/templates/${template.key}/versions/${chosen.id}/restore`));
      toast.success('This version is in use again.');
      onClose();
    } catch (failure) {
      toast.error(errorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 md:grid-cols-[17rem_1fr]">
      <ul aria-label="Versions" className="grid max-h-[60vh] content-start gap-1.5 overflow-y-auto max-md:max-h-52">
        {list.map((version, i) => (
          <li key={version.id}>
            <button type="button" aria-pressed={version === chosen} onClick={() => setChosen(version)} className={cn('w-full rounded-xl border px-3 py-2.5 text-left transition-colors', version === chosen ? 'border-brand-500 bg-brand-50' : 'border-line hover:border-brand-300')}>
              <span className="block text-sm font-semibold text-ink-900">{dateTime(version.created_at)}</span>
              <span className="block truncate text-[13px] text-ink-500">{version.editor ?? 'Unknown'}{i === 0 && template.is_changed && ' · in use'}</span>
              <span className="block truncate text-[13px] text-ink-600">{withExamples(version.design.subject, variables)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="min-w-0">
        {mayEdit && <Button className="mb-3" loading={busy} disabled={template.is_changed && chosen === list[0]} onClick={() => void restore()}>Use this version again</Button>}
        {error && <Alert tone="error">{error}</Alert>}
        <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-line">{preview ? <MailFrame html={preview.html} title="This version" /> : <Skeleton className="h-96" />}</div>
      </div>
    </div>
  );
}
