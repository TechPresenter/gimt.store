'use client';

import { useId } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form, TextField } from '@/components/admin/kit/form';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { ReportConfig, SavedReport } from '@/types/analytics';
import { periodText, splitText } from './config';

export type Task = 'save' | 'copy' | 'rename';
const WORDS: Record<Task, { title: string; button: string; message: string }> = {
  save: { title: 'Save this report', button: 'Save report', message: 'Report saved' },
  copy: { title: 'Save as a new report', button: 'Save copy', message: 'Copy saved' },
  rename: { title: 'Rename the report', button: 'Rename', message: 'Report renamed' },
};

interface SaveDialogProps {
  task: Task;
  open: boolean;
  onClose: () => void;
  config: ReportConfig;
  /** The report that is copied or renamed. */
  report: SavedReport | null;
  onSaved: (report: SavedReport) => void;
}

/** Asks for the name. Give it a key, so that it starts fresh. */
export function SaveDialog({ task, open, onClose, config, report, onSaved }: SaveDialogProps) {
  const id = useId();
  const words = WORDS[task];
  const form = useAdminForm({
    initial: { name: report ? (task === 'copy' ? `${report.name} (copy)`.slice(0, 80) : report.name) : '' },
    // A new name leaves the saved report itself as it is: changes that are not saved yet stay so.
    save: ({ name }) => (task === 'rename' && report ? adminApi.put<SavedReport>(`/analytics/reports/${report.id}`, { name, config: report.config }) : adminApi.post<SavedReport>('/analytics/reports', { name, config })),
    check: ({ name }): Record<string, string> => (name.trim() ? {} : { name: 'Enter a name.' }),
    savedMessage: words.message,
    warnUnsaved: false,
    onSaved: (result) => {
      onClose();
      onSaved(result);
    },
  });
  return (
    <Modal
      open={open}
      onClose={() => !form.saving && onClose()}
      title={words.title}
      size="sm"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={form.saving}>
            Cancel
          </Button>
          <Button type="submit" form={id} loading={form.saving}>
            {words.button}
          </Button>
        </div>
      }
    >
      <Form id={id} form={form}>
        <TextField form={form} name="name" label="Name" required maxLength={80} placeholder="Sources of the last 30 days" data-autofocus hint="The whole team sees it." />
        {task !== 'rename' && (
          <p className="mt-4 text-[13px]">
            {splitText(config)}. Period: {periodText(config)}
            {typeof config.period === 'string' ? ', moves along with the calendar' : ', always these days'}.
          </p>
        )}
      </Form>
    </Modal>
  );
}

/** Asks, deletes, and says whether it was done. */
export function useDeleteReport() {
  const confirm = useConfirm();
  return (report: SavedReport) =>
    confirm({ title: `Delete “${report.name}”?`, text: 'The report is gone for the whole team. The visits themselves stay.', confirmLabel: 'Delete report', danger: true, run: () => adminApi.del(`/analytics/reports/${report.id}`) });
}
