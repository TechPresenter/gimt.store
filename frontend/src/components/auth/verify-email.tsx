'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/providers/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { loginUrl, routes } from '@/lib/urls';

export function VerifyEmail({ token }: { token: string }) {
  const { user, refresh } = useAuth();
  const [result, setResult] = useState<{ ok: boolean; message: string; retry?: boolean } | null>(token ? null : { ok: false, message: 'The link is incomplete. Please open it from the e-mail again.' });
  const [attempt, setAttempt] = useState(0);
  const sent = useRef(-1);

  useEffect(() => {
    // The token works once, so each attempt is sent once.
    if (!token || sent.current === attempt) return;
    sent.current = attempt;
    api.post<{ message: string }>('/auth/verify-email', { token }).then(
      ({ message }) => {
        setResult({ ok: true, message });
        void refresh();
      },
      (error: unknown) => setResult({ ok: false, message: errorMessage(error), retry: error instanceof ApiError && error.status !== 422 }),
    );
  }, [token, attempt, refresh]);

  if (!result) {
    return (
      <p role="status" className="flex items-center gap-3 py-4 text-ink-900">
        <Spinner size={22} /> Confirming your e-mail address…
      </p>
    );
  }
  const retry = () => {
    setResult(null);
    setAttempt((n) => n + 1);
  };
  return (
    <div className="space-y-5">
      <Alert tone={result.ok ? 'success' : 'error'} title={result.ok ? 'E-mail confirmed' : 'We could not confirm this address'}>
        {result.message}
      </Alert>
      <div className="flex flex-wrap gap-3">
        {result.retry && <Button onClick={retry}>Try again</Button>}
        <Button href={user ? routes.profile : loginUrl(routes.profile)} variant={result.retry ? 'outline' : 'primary'}>
          {result.ok ? 'Go to my account' : user ? 'Send a new link from my profile' : 'Sign in for a new link'}
        </Button>
        <Button href={routes.shop} variant="outline">
          Start shopping
        </Button>
      </div>
    </div>
  );
}
