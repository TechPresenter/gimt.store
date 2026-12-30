'use client';

import { Users } from 'lucide-react';
import { cn } from '@/lib/cn';
import { number, plural } from '@/lib/format';
import type { RuleSet } from '@/types/email';
import { useAudience } from './use-audience';

/** The live number of people, with the newest few as a proof. */
export function AudienceCount({ rules }: { rules: RuleSet }) {
  const { audience, error, isLoading } = useAudience(rules);
  return (
    <div className="rounded-xl bg-brand-50/70 px-4 py-3">
      <p role="status" className={cn('flex items-center gap-2.5 text-sm transition-opacity', isLoading && 'opacity-60')}>
        <Users size={18} aria-hidden className="shrink-0 text-brand-700" />
        {error ? (
          <span>{error}</span>
        ) : audience ? (
          <span>
            <b className="text-base text-ink-900">{number(audience.count)}</b> {audience.count === 1 ? 'person gets' : 'people get'} this mail at the moment
          </span>
        ) : (
          <span>Counting…</span>
        )}
      </p>
      {!!audience?.sample.length && (
        <details className="mt-2 text-[13px]">
          <summary className="cursor-pointer font-medium text-brand-700">Who, for example?</summary>
          <ul className="mt-1.5 divide-y divide-brand-100">
            {audience.sample.map((person) => (
              <li key={person.email} className="flex justify-between gap-3 py-1.5">
                <span className="min-w-0 truncate text-ink-900" title={person.email}>{person.name ?? person.email}</span>
                <span className="shrink-0 text-ink-500">{[person.state, plural(person.orders, 'order')].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {audience?.count === 0 && <p className="mt-1.5 text-[13px]">Only people who agreed to offers are counted. Loosen the conditions, or wait until more have agreed.</p>}
    </div>
  );
}
