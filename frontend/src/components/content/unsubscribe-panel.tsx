'use client';

import { MailCheck, MailX } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { api, type ApiError } from '@/lib/api-client';
import { useApi, useSubmit } from '@/lib/use-api';
import { routes } from '@/lib/urls';
import type { UnsubscribeState } from '@/types/email';

/** Asks first: mail scanners open links, and that alone must not unsubscribe anyone. */
export function UnsubscribePanel({ token }: { token: string | null }) {
  const { data: state, error, loading, setData } = useApi<UnsubscribeState>(token && '/email/unsubscribe', { token });
  const change = useSubmit((action: 'unsubscribe' | 'resubscribe') => api.post<UnsubscribeState>(`/email/${action}`, { token }), setData);
  const { title, text } = describe(state, error);
  const isLeft = state?.is_subscribed === false && !state.is_test;
  const Icon = state?.is_subscribed === false ? MailX : MailCheck;

  return (
    <div data-clarity-mask="true" className="mx-auto my-10 max-w-lg rounded-2xl border border-line bg-surface p-7 text-center shadow-card sm:my-16 sm:p-10">
      <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-50 text-brand-700">
        <Icon size={30} aria-hidden />
      </span>
      {loading ? (
        <div aria-busy className="mt-5 grid justify-items-center gap-3">
          <Skeleton className="h-7 w-64 max-w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      ) : (
        <div role="status">
          <h1 className="mt-4 text-2xl">{title}</h1>
          <p className="mt-2 text-[15px] leading-relaxed">{text}</p>
        </div>
      )}
      {change.error && (
        <Alert tone="error" className="mt-4 text-left">
          {change.error.message}
        </Alert>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {state?.is_subscribed && (
          <Button loading={change.pending} onClick={() => void change.run('unsubscribe')}>
            Unsubscribe
          </Button>
        )}
        {isLeft && (
          <Button variant="outline" loading={change.pending} onClick={() => void change.run('resubscribe')}>
            That was a mistake, keep me subscribed
          </Button>
        )}
        <Button href={routes.home} variant={isLeft ? 'ghost' : 'outline'}>
          Go to the homepage
        </Button>
      </div>
    </div>
  );
}

function describe(state: UnsubscribeState | null, error: ApiError | null): { title: string; text: string } {
  if (!state) {
    const isWrongLink = !error || error.status === 422;
    return { title: 'Unsubscribe', text: isWrongLink ? 'This link is not complete or no longer works. Please use the unsubscribe link in our latest e-mail.' : error.message };
  }
  if (state.is_test) {
    return { title: 'This is a test mail', text: 'In a real mail this link takes the reader off the list. Nothing has been changed.' };
  }
  return state.is_subscribed
    ? { title: 'No more offers by e-mail?', text: `We will stop sending news and offers to ${state.email}. E-mails about your orders and your account still reach you.` }
    : { title: 'You are unsubscribed', text: `${state.email} gets no more news and offers from us. E-mails about your orders and your account still reach you.` };
}
