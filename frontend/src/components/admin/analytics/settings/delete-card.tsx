'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { adminApi } from '@/lib/admin/api';
import { plural } from '@/lib/format';
import { useSubmit } from '@/lib/use-api';
import type { AnalyticsSettings } from '@/types/analytics';

const WORD = 'DELETE';

export function DeleteCard({ stored, onDeleted }: Pick<AnalyticsSettings, 'stored'> & { onDeleted: (settings: AnalyticsSettings) => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState('');
  const { run, pending, error, reset } = useSubmit(
    () => adminApi.del<AnalyticsSettings>('/analytics/visits'),
    (settings) => {
      setOpen(false);
      onDeleted(settings);
      toast.success('All visitor statistics are deleted');
    },
  );
  const isSure = word.trim().toUpperCase() === WORD;
  return (
    <ChartCard title="Start again from zero" icon={<Trash2 />}>
      <p className="text-sm text-ink-600">Deletes every visit that was ever counted, for example after trying things out. Orders, customers and saved reports stay.</p>
      <Button
        variant="outline"
        className="mt-3.5 self-start text-rose!"
        disabled={!stored.since}
        onClick={() => {
          setWord('');
          reset();
          setOpen(true);
        }}
      >
        Delete all statistics
      </Button>
      <Modal
        open={open}
        onClose={() => !pending && setOpen(false)}
        title="Delete all statistics?"
        size="sm"
        footer={
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Go back
            </Button>
            <Button type="submit" form="delete-statistics" variant="danger" loading={pending} disabled={!isSure}>
              Delete everything
            </Button>
          </div>
        }
      >
        <form
          id="delete-statistics"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (isSure && !pending) void run();
          }}
        >
          <p>
            {plural(stored.visits, 'visit')} with {plural(stored.views, 'opened page')} and all daily totals are deleted. This cannot be undone.
          </p>
          {error && <Alert tone="error">{error.message}</Alert>}
          <Field label={`Type ${WORD} to go on`}>
            <Input value={word} autoComplete="off" onChange={(e) => setWord(e.target.value)} />
          </Field>
        </form>
      </Modal>
    </ChartCard>
  );
}
