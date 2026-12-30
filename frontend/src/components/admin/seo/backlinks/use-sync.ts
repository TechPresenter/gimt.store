'use client';

import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import type { SeoSync, SeoSyncResult } from '@/types/seo';

/** Does work of the night now. It stops after some seconds, and the server goes on with the rest by itself. */
export function useSync(part: 'bing' | 'visits' | 'vitals', { before, done, onDone }: { before?: SeoSync; /** Said when it went through to the end. */ done: string; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const { message, done_at } = await adminApi.post<SeoSyncResult>(`/seo/sync/${part}`);
      if (message) toast.error(message);
      else toast.success(done_at && done_at !== before?.done_at ? done : 'The first part is done. The rest follows by itself within some minutes.');
      onDone();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}
