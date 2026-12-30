'use client';

import { ChevronDown, CircleCheck, FileCheck2, ListChecks, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Hint } from '@/components/admin/kit/hint';
import { InsightList, type InsightTone } from '@/components/admin/kit/insight-list';
import { PasswordConfirm } from '@/components/admin/kit/password-confirm';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { dateTime, number } from '@/lib/format';
import type { SecurityCheck, SecurityOverview } from '@/types/security';

/** Worst first. */
const STATES = ['failed', 'look', 'ok'] as const satisfies SecurityCheck['state'][];
const TONES = { failed: 'bad', look: 'warn', ok: 'good' } as const satisfies Record<SecurityCheck['state'], InsightTone>;
const PARTS = { failed: 'bg-rose', look: 'bg-sun-500', ok: 'bg-mint' } as const satisfies Record<SecurityCheck['state'], string>;
/** So many are shown at first, and never "1 more". */
const FIRST = 4;
/** The check that compares the files of the server with those that were accepted; it is put right on this card. */
const CODE = 'code';
const insights = (checks: SecurityCheck[]) => checks.map(({ key, state, title, text, href }) => ({ key, tone: TONES[state], title, text, href: key === CODE ? null : href }));

interface ChecksCardProps {
  checks: SecurityOverview['checks'];
  onChange: (overview: SecurityOverview) => void;
}

export function ChecksCard({ checks: { ran_at, items }, onChange }: ChecksCardProps) {
  const canEdit = useAdmin().can('staff', 'edit');
  const toast = useToast();
  const [running, setRunning] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const sorted = STATES.flatMap((state) => items.filter((check) => check.state === state));
  const passed = sorted.filter((check) => check.state === 'ok');
  const open = sorted.filter((check) => check.state !== 'ok');
  const visible = showAll || open.length <= FIRST + 1 ? open : open.slice(0, FIRST);
  const codeAt = visible.findIndex((check) => check.key === CODE);
  const code = visible[codeAt];

  async function run() {
    setRunning(true);
    try {
      const answer = await adminApi.post<SecurityOverview>('/security/checks');
      onChange(answer);
      const left = answer.checks.items.filter((check) => check.state !== 'ok').length;
      toast.success(left ? `Checks done, ${number(left)} to look at` : 'All checks passed');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRunning(false);
    }
  }

  const runButton = canEdit && (
    <Button size="sm" variant="outline" icon={<RefreshCw size={15} />} loading={running} onClick={() => void run()}>
      Run checks
    </Button>
  );

  return (
    <ChartCard title="Security checks" icon={<ListChecks />} description={ran_at && <time dateTime={ran_at} title={dateTime(ran_at)}>Last run {timeAgo(ran_at)}</time>} action={!!items.length && runButton} flush>
      {items.length ? (
        <>
          <div className="px-5 pb-4">
            <p role="status" className="text-[15px] font-semibold text-ink-950">
              {passed.length === items.length ? `All ${number(items.length)} checks passed` : `${number(passed.length)} of ${number(items.length)} checks passed`}
            </p>
            <div aria-hidden className="mt-2 flex gap-1">
              {[...sorted].reverse().map((check) => (
                <span key={check.key} className={cn('h-2 flex-1 rounded-full', PARTS[check.state])} />
              ))}
            </div>
          </div>
          {code && <InsightList label="Look at these first" items={insights(visible.slice(0, codeAt + 1))} />}
          {code && canEdit && (
            <div className="-mt-1 pb-3.5 pl-16">
              <Button size="sm" variant="outline" icon={<FileCheck2 size={15} />} onClick={() => setAccepting(true)}>
                Accept current code
              </Button>
            </div>
          )}
          {visible.length > codeAt + 1 && <InsightList label="To look at" items={insights(visible.slice(codeAt + 1))} />}
          {visible.length < open.length && (
            <div className="border-t border-line px-3 py-2">
              <Button size="sm" variant="ghost" icon={<ChevronDown size={16} />} onClick={() => setShowAll(true)}>
                Show {number(open.length - visible.length)} more
              </Button>
            </div>
          )}
          {passed.length > 0 && (
            <ul aria-label="Passed" className="grid flex-1 content-start gap-x-6 gap-y-2.5 border-t border-line px-5 py-4 sm:grid-cols-2">
              {passed.map(({ key, title, text }) => (
                <li key={key} className="flex min-w-0 items-center gap-2 text-[13.5px] leading-snug font-medium text-ink-950">
                  <CircleCheck size={18} aria-hidden className="shrink-0 text-mint" />
                  {title}
                  <Hint label={title} text={text} />
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <EmptyState compact icon={<ListChecks />} title="Not checked yet" text="The results of the checks appear here." action={runButton} />
      )}
      <PasswordConfirm
        open={accepting}
        onClose={() => setAccepting(false)}
        title="Accept the current code?"
        text={
          code?.state === 'failed'
            ? 'Do this only when you or your developer updated the shop. If nobody did, somebody else may have changed the files: ask your server admin first.'
            : 'Do this when you know that the server is clean, best right after the shop was set up. Later changes of the files then show here.'
        }
        confirmLabel="Accept code"
        run={(password) => adminApi.post<SecurityOverview>('/security/checks/accept-code', { password })}
        onDone={(answer) => {
          onChange(answer);
          toast.success('Code accepted');
        }}
      />
    </ChartCard>
  );
}
