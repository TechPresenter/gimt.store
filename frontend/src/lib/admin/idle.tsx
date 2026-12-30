'use client';

import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { api } from '@/lib/api-client';
import { plural } from '@/lib/format';
import { readStored, writeStored } from '@/lib/storage';
import type { SessionLeft } from '@/types/security';
import { ADMIN_EXPIRED_EVENT, adminApi } from './api';
import { DEADLINE_KEY, useSession } from './session';

const KEEP_EVERY = 60_000;
const WARN_BEFORE = 120;
const ACTIVITY = ['pointerdown', 'keydown', 'wheel'] as const;
const LISTEN = { passive: true, capture: true } as const;

/** What all windows of the panel know together: whose session it is, and when it ends without activity (ms). */
interface Deadline {
  user: number;
  until: number;
}

interface Idle {
  /** null while the server does not say. */
  until: () => number | null;
  total: number;
}
const IdleContext = createContext<Idle>({ until: () => null, total: 0 });

/** Seconds until the session ends without activity, once a second; null = not known. */
export function useSecondsLeft(): { left: number | null; total: number } {
  const { until, total } = use(IdleContext);
  const read = useCallback(() => {
    const end = until();
    return end === null ? null : Math.max(0, Math.round((end - Date.now()) / 1000));
  }, [until]);
  const [left, setLeft] = useState(read);
  useEffect(() => {
    setLeft(read());
    const timer = setInterval(() => setLeft(read()), 1000);
    return () => clearInterval(timer);
  }, [read]);
  return { left, total };
}

export const clock = (seconds: number) => {
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s).padStart(2, '0')}`;
};

/** Tells the server that somebody works here, and signs out when nobody does. The limit is set under Security, Sign-in policy. */
export function IdleProvider({ children }: { children: ReactNode }) {
  const { me, leave, refresh } = useSession();
  const user = me?.user.id;
  const total = me?.security?.idle_seconds ?? 0;
  const [warning, setWarning] = useState(false);
  const known = useRef<number | null>(null);
  const isOpen = useRef(true);
  /** Work of this window that the server has not heard of yet, and when it last heard something. */
  const report = useRef({ isDue: false, sentAt: 0 });

  const until = useCallback(() => {
    const shared = readStored<Deadline | null>(DEADLINE_KEY, null);
    if (shared && shared.user === user) known.current = shared.until;
    return total ? known.current : null;
  }, [user, total]);

  const extend = useCallback(
    (seconds: number) => {
      // An answer that comes after signing out must not leave a note behind.
      if (!isOpen.current) return;
      known.current = Date.now() + seconds * 1000;
      writeStored(DEADLINE_KEY, { user, until: known.current });
    },
    [user],
  );

  useLayoutEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  useLayoutEffect(() => {
    if (!me?.security) return;
    extend(me.security.seconds_left);
    report.current = { isDue: false, sentAt: Date.now() };
  }, [me, extend]);

  /** At most once a minute; what happened meanwhile follows when the minute is over. */
  const send = useCallback(() => {
    const now = Date.now();
    if (!report.current.isDue || now - report.current.sentAt < KEEP_EVERY) return;
    report.current = { isDue: false, sentAt: now };
    adminApi.post<SessionLeft>('/session/keep').then(
      ({ seconds_left }) => extend(seconds_left),
      () => {
        report.current.isDue = true;
      },
    );
  }, [extend]);

  const keep = useCallback(() => {
    // The first click after the computer has slept too long comes before the timer below.
    if ((until() ?? 0) <= Date.now()) return;
    extend(total);
    setWarning(false);
    report.current.isDue = true;
    send();
  }, [until, extend, send, total]);

  useEffect(() => {
    if (!total) return;
    const notice = `You were signed out after ${plural(Math.round(total / 60), 'minute')} without activity.`;
    const watched = new Set<EventTarget>();
    let seenAt = 0;

    const onActivity = () => {
      if (warning || Date.now() - seenAt < 1000) return;
      seenAt = Date.now();
      keep();
    };
    const watch = (target: EventTarget | null) => {
      if (!target || watched.has(target)) return;
      watched.add(target);
      for (const type of ACTIVITY) target.addEventListener(type, onActivity, LISTEN);
    };

    const tick = () => {
      const shared = readStored<Deadline | null>(DEADLINE_KEY, null);
      if (shared && shared.user !== user) {
        // Somebody else has signed in from another window. The answer starts this one afresh.
        clearInterval(timer);
        return refresh();
      }
      const left = ((until() ?? Infinity) - Date.now()) / 1000;
      if (left <= 0) {
        clearInterval(timer);
        const done = () => leave(notice);
        return void api.post('/admin/logout').then(done, done);
      }
      setWarning(left <= WARN_BEFORE && total > WARN_BEFORE * 1.5);
      send();
      // Work inside a preview, such as that of the design studio, does not reach this window.
      for (const frame of document.querySelectorAll('iframe')) watch(frame.contentDocument);
    };
    const isTimeOver = () => (known.current ?? Infinity) - Date.now() < 3000;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== DEADLINE_KEY) return;
      if (readStored(DEADLINE_KEY, null)) tick();
      // Signed out in another window: by hand, or because the time was over in all of them.
      else leave(isTimeOver() ? notice : undefined);
    };
    // The server may be a moment faster than this clock. Otherwise somebody has ended the session from another device.
    const onExpired = () => leave(isTimeOver() ? notice : 'This session was ended. Please sign in again.');

    const timer = setInterval(tick, 1000);
    watch(window);
    window.addEventListener('storage', onStorage);
    window.addEventListener(ADMIN_EXPIRED_EVENT, onExpired);
    return () => {
      clearInterval(timer);
      for (const target of watched) for (const type of ACTIVITY) target.removeEventListener(type, onActivity, LISTEN);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(ADMIN_EXPIRED_EVENT, onExpired);
    };
  }, [me, user, total, warning, until, keep, send, leave, refresh]);

  const value = useMemo(() => ({ until, total }), [until, total]);
  return (
    <IdleContext value={value}>
      {children}
      {/* The dialog also reports that it was closed because of another window, which is no activity. */}
      <Modal open={warning} onClose={() => warning && keep()} title="Are you still there?" size="sm">
        <Remaining />
        <Button full size="lg" className="mt-5" onClick={keep} data-autofocus>
          Stay signed in
        </Button>
      </Modal>
    </IdleContext>
  );
}

function Remaining() {
  const { left } = useSecondsLeft();
  return (
    <p>
      You will be signed out in <b className="text-ink-950 tabular-nums">{clock(left ?? 0)}</b>. Changes that are not saved are lost.
    </p>
  );
}
