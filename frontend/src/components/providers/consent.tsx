'use client';

import Link from 'next/link';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SiteSettings } from '@/types/api';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { startAnalytics } from '@/lib/analytics';
import { answersAfter, answerTo, groupsToAsk, idsFor, type Answers, type ConsentGroup } from '@/lib/consent';
import { useT } from '@/lib/i18n';
import { readStored, writeStored } from '@/lib/storage';
import { routes } from '@/lib/urls';
import { refusesTracking } from '@/lib/visits/skip';

interface ConsentContextValue {
  /** Groups the visitor has agreed to. */
  allows: ConsentGroup[];
  /** Analytics tags are loaded: only now does track() reach them. */
  isCounting: boolean;
  /** false when nothing here asks for permission: no banner. */
  needed: boolean;
  /** Shows the banner again, for "Cookie settings". */
  reopen: () => void;
}

const STORAGE_KEY = 'gimt_consent';
const NOTHING: ConsentGroup[] = [];
const ConsentContext = createContext<ConsentContextValue>({ allows: NOTHING, isCounting: false, needed: false, reopen: () => {} });
export const useConsent = () => use(ConsentContext);

/** Before there were groups the answer was one word, and the question was about statistics. */
function readAnswers(): Answers {
  const stored = readStored<Answers | 'accepted' | 'declined' | null>(STORAGE_KEY, null);
  if (stored === 'accepted') return { analytics: true };
  if (stored === 'declined') return { analytics: false, marketing: false };
  return stored && typeof stored === 'object' ? stored : {};
}

interface ConsentProviderProps {
  ids: SiteSettings['analytics'];
  /** Groups whose tags and scripts store something. */
  inUse: ConsentGroup[];
  /** The shop's own counter would like to know visitors again when they come back. */
  recognises: boolean;
  children: ReactNode;
}

/** Asks for permission, and loads GA4, GTM, Meta Pixel and Clarity only after a yes. */
export function ConsentProvider({ ids, inUse, recognises, children }: ConsentProviderProps) {
  const t = useT();
  const groups = useMemo(() => groupsToAsk(inUse, recognises), [inUse, recognises]);
  const onlyRecognises = recognises && !inUse.length;
  const needed = groups.length > 0;
  const [allows, setAllows] = useState(NOTHING);
  const [ticked, setTicked] = useState(NOTHING);
  const [open, setOpen] = useState(false);

  const start = useCallback(
    (allowed: ConsentGroup[]) => {
      setAllows(allowed);
      startAnalytics(idsFor(ids, allowed), allowed);
    },
    [ids],
  );
  useEffect(() => {
    if (!needed) return;
    const answers = readAnswers();
    const allowed = groups.filter((group) => answerTo(group, answers, onlyRecognises));
    setTicked(allowed);
    // Who has told the browser not to be tracked is not recognised anyway.
    setOpen(groups.some((group) => answerTo(group, answers, onlyRecognises) === undefined) && !(onlyRecognises && refusesTracking()));
    if (allowed.length) start(allowed);
  }, [needed, groups, onlyRecognises, start]);

  function choose(chosen: ConsentGroup[]) {
    writeStored(STORAGE_KEY, answersAfter(chosen, groups, readAnswers(), onlyRecognises));
    setTicked(chosen);
    setOpen(false);
    // Loaded tags cannot be unloaded, so another choice needs a fresh page.
    if (allows.length && chosen.join() !== allows.join()) return location.reload();
    if (chosen.length) start(chosen);
  }

  const reopen = useCallback(() => setOpen(true), []);
  const value = useMemo(() => ({ allows, isCounting: Object.values(idsFor(ids, allows)).some(Boolean), needed, reopen }), [ids, allows, needed, reopen]);
  const [only] = groups;
  return (
    <ConsentContext value={value}>
      {children}
      {open && (
        <section
          data-consent
          aria-label={t('consent.title')}
          className="fixed inset-x-3 bottom-[calc(var(--dock)+1.25rem)] z-50 mx-auto max-w-2xl animate-fade-up rounded-2xl border border-line bg-surface p-4 shadow-pop sm:p-5"
        >
          <h2 className="text-base">{t('consent.title')}</h2>
          <p className="mt-1 text-[13px] leading-5">
            {t(onlyRecognises ? 'consent.textReturning' : groups.length > 1 ? 'consent.textBoth' : only === 'marketing' ? 'consent.textMarketing' : 'consent.text')}{' '}
            {recognises && !onlyRecognises && `${t('consent.returning')} `}
            <Link href={routes.privacy} className="font-medium text-brand-700 underline underline-offset-2">
              {t('consent.policy')}
            </Link>
          </p>
          {groups.length > 1 && (
            <div className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1">
              {groups.map((group) => (
                <Checkbox
                  key={group}
                  label={t(`consent.${group}`)}
                  checked={ticked.includes(group)}
                  onChange={() => setTicked(groups.filter((one) => (one === group ? !ticked.includes(one) : ticked.includes(one))))}
                />
              ))}
            </div>
          )}
          <div className="mt-3.5 flex flex-wrap gap-2.5">
            <Button size="sm" onClick={() => choose(groups)}>
              {t(groups.length > 1 ? 'consent.all' : only === 'marketing' ? 'consent.acceptMarketing' : 'consent.accept')}
            </Button>
            {groups.length > 1 && (
              <Button size="sm" variant="outline" disabled={!ticked.length} onClick={() => choose(ticked)}>
                {t('consent.chosen')}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => choose(NOTHING)}>
              {t('consent.decline')}
            </Button>
          </div>
        </section>
      )}
    </ConsentContext>
  );
}
