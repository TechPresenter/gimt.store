'use client';

import { WifiOff } from 'lucide-react';
import { useNow } from '@/components/ui/countdown';
import { PageHeader } from '@/components/admin/kit/page-header';
import { TonePill } from '@/components/admin/kit/status-pill';
import { duration } from '@/lib/format';
import { ReportView } from '../shared/frame';
import { LiveView } from './live-view';
import { useLive } from './use-live';

export function LivePage() {
  const live = useLive();
  const { data, error, answeredAt } = live;
  return (
    <>
      <PageHeader title="Real-time" actions={answeredAt && <LastAnswer at={answeredAt} isLost={!!error} />} />
      {/* A lost connection is said beside the title; the last numbers stay. */}
      <ReportView of={{ ...live, error: data ? null : error }}>{(numbers) => <LiveView data={numbers} credit={live.meta?.state.credit} />}</ReportView>
    </>
  );
}

function LastAnswer({ at, isLost }: { at: number; isLost: boolean }) {
  const seconds = Math.max(0, Math.round(((useNow() ?? at) - at) / 1000));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-ink-600">
      <span className="tabular-nums">Updated {seconds < 2 ? 'just now' : `${duration(seconds)} ago`}</span>
      <span role="status">
        {isLost && (
          <TonePill tone="amber">
            <WifiOff size={14} aria-hidden /> No connection, trying again
          </TonePill>
        )}
      </span>
    </div>
  );
}
