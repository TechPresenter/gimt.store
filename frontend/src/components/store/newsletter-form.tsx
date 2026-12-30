'use client';

import { CircleCheck, Mail } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { track } from '@/lib/analytics';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { useSubmit } from '@/lib/use-api';
import { useFields } from '@/lib/use-fields';
import { isEmail } from '@/lib/validation';

interface NewsletterFormProps {
  /** Stored with the subscriber. */
  source: string;
  /** "dark": small and white, for the footer. "light": larger, for pages. */
  look?: 'dark' | 'light';
  /** Text of the design document; empty for "Subscribe" and the answer of the server. */
  button?: string;
  successText?: string;
}

/** White e-mail field with a purple button. */
export function NewsletterForm({ source, look = 'dark', button, successText }: NewsletterFormProps) {
  const t = useT();
  const id = useId();
  const { form, ready, values: { email }, text } = useFields({ email: '' });
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { run, pending, error } = useSubmit(
    () => api.post<{ message: string }>('/newsletter', { email: email.trim(), source }),
    ({ message }) => {
      setDone(successText ? t.text(successText) : message);
      track('generate_lead', { kind: 'newsletter' });
    },
  );
  const light = look === 'light';

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const invalid = isEmail(email);
    setProblem(invalid);
    if (!invalid) void run();
  }

  if (done) {
    return (
      <p role="status" className={cn('flex items-start gap-2 rounded-lg px-3.5 py-2.5', light ? 'bg-mint-soft text-[15px] text-mint-ink' : 'bg-white/10 text-[13px] text-white')}>
        <CircleCheck size={18} aria-hidden className={cn('mt-px shrink-0', !light && 'text-[#6ee7a8]')} />
        {done}
      </p>
    );
  }
  const message = problem ?? error?.fields.email ?? error?.message;
  const label = button ? t.text(button) : t('footer.subscribe');
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate>
      <div className={cn('flex overflow-hidden border bg-surface focus-within:ring-3 focus-within:ring-brand-400/60', light ? 'h-[52px] rounded-(--radius-search,var(--radius-xl)) border-brand-200 p-1 shadow-card' : 'h-10 rounded-(--radius-search,var(--radius-lg)) border-surface xl:h-9 2xl:h-[34px]')}>
        <label className="flex min-w-0 flex-1 items-center gap-2.5 pl-3">
          <span className="sr-only">{t('footer.email')}</span>
          <Mail size={17} aria-hidden className={cn('shrink-0 text-ink-600', !light && 'xl:max-2xl:hidden')} />
          <input
            {...text('email')}
            type="email"
            autoComplete="email"
            placeholder={t('footer.email')}
            aria-invalid={!!message || undefined}
            aria-describedby={message ? id : undefined}
            className={cn('h-full min-w-0 flex-1 bg-transparent text-base text-ellipsis text-ink-900 outline-none placeholder:text-ink-500', !light && 'md:text-[13px] xl:text-xs')}
          />
        </label>
        <button
          type="submit"
          data-btn
          disabled={!ready || pending}
          className={cn(
            'flex shrink-0 items-center justify-center bg-linear-to-r from-join-from to-join-to font-semibold text-btn-ink btn-ring transition hover:brightness-115',
            light ? 'min-w-28 rounded-[9px] px-5 text-[15px]' : 'min-w-[90px] rounded-[7px] px-2.5 text-[13px] xl:max-2xl:min-w-0 xl:max-2xl:text-[12px]',
          )}
        >
          {pending ? <Spinner size={16} label={label} /> : label}
        </button>
      </div>
      {message && (
        <p id={id} role="alert" className={cn('mt-1.5 text-[13px] font-medium', light ? 'text-rose-ink' : 'text-[#ffb3c4]')}>
          {message}
        </p>
      )}
    </form>
  );
}
