'use client';

import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { errorMessage } from '@/lib/api-client';
import { dateTime } from '@/lib/format';
import type { SeoSync, SeoSyncResult } from '@/types/seo';

interface SyncButtonProps {
  part: 'rankings' | 'indexing';
  label: string;
  /** Said when there was nothing left to fetch. */
  nothing: string;
  onDone: () => void;
}

/** Does the work of the night now. It stops after some seconds, and the server goes on with the rest by itself. */
export function SyncButton({ part, label, nothing, onDone }: SyncButtonProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const { steps, message } = await adminApi.post<SeoSyncResult>(`/seo/sync/${part}`);
      if (message) toast.error(message);
      else if (steps) toast.success('New numbers are here. If something is left, it follows by itself within some minutes.');
      else toast.info(nothing);
      onDone();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button variant="outline" icon={<RefreshCw size={16} />} loading={busy} onClick={() => void run()}>
      {label}
    </Button>
  );
}

/** The time planned; the work starts up to some minutes later. */
export const nextTime = ({ next_at }: SeoSync) => (Date.parse(next_at) > Date.now() ? `on ${dateTime(next_at)}` : 'within some minutes');

/** "Fetched 3 h ago, again on 29 Dec 2026, 4:10 am" */
export const syncText = (sync: SeoSync, verb: string) => (sync.done_at ? `${verb} ${timeAgo(sync.done_at)}, again ${nextTime(sync)}` : `Not ${verb.toLowerCase()} yet, planned ${nextTime(sync)}`);

/** Why the work of the night waits, and that nothing is connected. One of them at most. */
export function SyncNotes({ isConnected, sync, what }: { isConnected: boolean; sync: SeoSync; /** "New places" */ what: string }) {
  if (!isConnected) {
    return (
      <Alert title="Google Search Console is not connected" action={<Button size="sm" variant="outline" href="/admin/seo/search">Connect</Button>}>
        {what} come from there, so nothing new arrives until then. Everything that was fetched before stays.
      </Alert>
    );
  }
  if (!sync.message) return null;
  return (
    <Alert tone="warning" title="Google could not be asked the last time">
      {sync.message} The shop tries again {nextTime(sync)}.
    </Alert>
  );
}
