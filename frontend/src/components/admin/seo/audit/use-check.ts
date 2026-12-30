'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import type { SeoAuditSummary } from '@/types/seo';

const PAUSE = 400;
const RETRY = 5000;

/** Moves a running check forward while its page is open, piece by piece. Without an open page the server's cron job goes on. */
export function useCheckProgress(start: SeoAuditSummary | null, onDone: (audit: SeoAuditSummary) => void) {
  const [audit, setAudit] = useState(start);
  const [problem, setProblem] = useState<string | null>(null);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });
  const id = audit?.is_running ? audit.id : null;

  useEffect(() => {
    if (!id) return;
    let timer: ReturnType<typeof setTimeout>;
    let left = false;
    const step = async () => {
      let next = PAUSE;
      try {
        const now = await adminApi.post<SeoAuditSummary>(`/seo/audits/${id}/work`, undefined, { quiet: true });
        if (left) return;
        setProblem(null);
        setAudit(now);
        if (!now.is_running) return done.current(now);
      } catch (error) {
        if (left) return;
        setProblem(errorMessage(error));
        next = RETRY;
      }
      timer = setTimeout(() => void step(), next);
    };
    void step();
    return () => {
      left = true;
      clearTimeout(timer);
    };
  }, [id]);

  return { audit, problem, follow: useCallback((next: SeoAuditSummary) => setAudit(next), []) };
}
