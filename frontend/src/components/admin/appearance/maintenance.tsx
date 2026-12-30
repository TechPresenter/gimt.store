'use client';

import { DoorClosed } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { refreshShop } from '@/lib/admin/refresh-shop';
import { ApiError, errorMessage } from '@/lib/api-client';
import { dateTime } from '@/lib/format';
import type { FeatureCenter, MaintenanceNotice } from '@/types/appearance';
import { DateTimeInput } from '../kit/inputs';
import { Block } from './block';

/** What visitors read while the shop is closed. For Super Admins only, as closing the shop itself. */
export function Maintenance({ notice, onAnswer }: { notice: MaintenanceNotice; onAnswer: (center: FeatureCenter) => void }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <Block id="maintenance" Icon={DoorClosed} title="Notice while the shop is closed" text="What visitors read when “Shop is open” is off" isOpen={isOpen} onOpen={setOpen} className="mt-3">
      <NoticeForm notice={notice} onAnswer={onAnswer} />
    </Block>
  );
}

interface NoticeFormProps {
  notice: MaintenanceNotice;
  /** After saving; the form waits for it. */
  onAnswer: (center: FeatureCenter) => void | Promise<void>;
  onCancel?: () => void;
}

/** The notice beside a picture of it. */
export function NoticeForm({ notice, onAnswer, onCancel }: NoticeFormProps) {
  const toast = useToast();
  const [draft, setDraft] = useState(notice);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (change: Partial<MaintenanceNotice>) => setDraft({ ...draft, ...change });
  const problem = (name: string) => error?.fields[`maintenance.${name}`];

  async function onSubmit(event: SyntheticEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const center = await adminApi.put<FeatureCenter>('/features', { maintenance: draft });
      void refreshShop();
      await onAnswer(center);
      toast.success('The notice is saved.');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError(0, 'unknown', errorMessage(cause)));
    } finally {
      setBusy(false);
    }
  }
  return (
    // By its own width: it stands on a page of its own and in a card.
    <form onSubmit={onSubmit} className="@container">
      <div className="grid items-start gap-5 @xl:grid-cols-2">
        <div className="grid min-w-0 gap-4">
          {error && !Object.keys(error.fields).length && <Alert tone="error">{error.message}</Alert>}
          <Field label="Title" error={problem('title')} required>
            <Input value={draft.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} />
          </Field>
          <Field label="Text" error={problem('text')}>
            <Textarea rows={3} value={draft.text} maxLength={400} onChange={(e) => set({ text: e.target.value })} />
          </Field>
          <Field label="Back by" hint="Only shown to visitors. You open the shop yourself with the switch." error={problem('until')}>
            <DateTimeInput value={draft.until} onChange={(until) => set({ until })} />
          </Field>
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" loading={busy}>
              Save notice
            </Button>
            {onCancel && (
              <Button variant="outline" disabled={busy} onClick={onCancel}>
                Cancel
              </Button>
            )}
          </div>
        </div>
        <figure className="min-w-0">
          <figcaption className="mb-1.5 text-[13px] font-semibold text-ink-900">What visitors see</figcaption>
          <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-line bg-soft p-6 text-center">
            <span aria-hidden className="flex size-14 items-center justify-center rounded-full bg-brand-100 text-brand-700">
              <DoorClosed size={26} />
            </span>
            <p className="mt-4 text-lg font-bold text-balance text-ink-950">{draft.title}</p>
            <p className="mt-1.5 max-w-xs text-sm text-ink-600">{draft.text}</p>
            {draft.until && <p className="mt-3 text-[13px] font-semibold text-brand-700">Back by {dateTime(draft.until)}</p>}
          </div>
        </figure>
      </div>
    </form>
  );
}
