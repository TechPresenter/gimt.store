'use client';

import { CalendarClock } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Form, FormField } from '@/components/admin/kit/form';
import { NumberInput } from '@/components/admin/kit/inputs';
import { PasswordConfirm } from '@/components/admin/kit/password-confirm';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { dateTime } from '@/lib/format';
import type { Backups } from '@/types/security';

type Schedule = Backups['schedule'];

const DAYS = [0, 1, 2, 3, 7, 14, 30];
const daysText = (days: number) => (days === 0 ? 'Off' : days === 1 ? 'Every day' : `Every ${days} days`);
const KEEP = { min: 1, max: 60 };
const SAVED = 'Plan saved';
/** Cron comes every minute; after this time without it something is wrong. */
const CRON_IS_LATE = 60 * 60_000;

export function ScheduleCard({ backups, onSaved }: { backups: Backups; onSaved: (backups: Backups) => void }) {
  const { schedule, cron_at } = backups;
  const canEdit = useAdmin().can('staff', 'edit');
  const { success } = useToast();
  const [isAsking, setIsAsking] = useState(false);
  const save = (values: Schedule & { password?: string }) => adminApi.put<Backups>('/security/backups/schedule', values);
  const done = (answer: Backups) => {
    onSaved(answer);
    form.reset(answer.schedule);
  };
  const check = ({ keep }: Schedule): Record<string, string> => (keep >= KEEP.min && keep <= KEEP.max ? {} : { keep: `Enter a number from ${KEEP.min} to ${KEEP.max}.` });
  const form = useAdminForm<Schedule, Backups>({ initial: schedule, save, savedMessage: SAVED, check, onSaved: done });
  const deletesSome = form.values.keep < schedule.keep;

  async function submit(event?: SyntheticEvent) {
    event?.preventDefault();
    if (deletesSome && !Object.keys(check(form.values)).length) setIsAsking(true);
    else await form.submit();
  }
  return (
    <ChartCard title="Plan" icon={<CalendarClock />}>
      <PasswordConfirm
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title="Keep fewer backups?"
        text="Older ones are deleted after the next backup."
        confirmLabel="Save"
        run={(password) => save({ ...form.values, password })}
        onDone={(answer: Backups) => {
          done(answer);
          success(SAVED);
        }}
      />
      <Form form={{ ...form, submit }}>
        {form.values.every_days > 0 && <CronNote cronAt={cron_at} />}
        <fieldset disabled={!canEdit} className="grid min-w-0 items-start gap-4 sm:grid-cols-[15rem_15rem_auto]">
          <FormField form={form} name="every_days" label="Make a backup">
            {(f) => (
              <Select value={String(f.value)} disabled={f.disabled} onChange={(e) => f.onChange(Number(e.target.value))} options={[...new Set([...DAYS, schedule.every_days])].sort((a, b) => a - b).map((days) => ({ value: String(days), label: daysText(days) }))} />
            )}
          </FormField>
          <FormField form={form} name="keep" label="Keep the newest" hint={deletesSome ? 'Older ones are deleted after the next backup.' : undefined}>
            {(f) => <NumberInput {...f} unit="backups" />}
          </FormField>
          {canEdit && (
            <Button type="submit" loading={form.saving} className="sm:mt-7 sm:justify-self-start">
              Save
            </Button>
          )}
        </fieldset>
      </Form>
    </ChartCard>
  );
}

/** Without cron nothing is made, whatever the plan says. */
function CronNote({ cronAt }: { cronAt: string | null }) {
  if (cronAt && Date.now() - Date.parse(cronAt) < CRON_IS_LATE) return null;
  return (
    <Alert tone="warning" className="mb-4" title="Planned backups do not happen at the moment">
      {cronAt ? `The timer of the server (cron) ran last on ${dateTime(cronAt)}. ` : 'The timer of the server (cron) has never run. '}
      Ask whoever looks after the server to add the line from docs/HOSTINGER.md or docs/DEPLOYMENT.md. Until then, use “Back up now”.
    </Alert>
  );
}
