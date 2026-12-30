'use client';

import { createContext, use, useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { AdminLook, AdminLookState } from '@/types/appearance';
import { readStored, writeStored } from '@/lib/storage';
import { adminApi } from '../api';
import { useSession } from '../session';
import { LOOK_STYLE, MINE_KEY, NOTHING_OF_MINE, type Mine } from './mine';
import { STANDARD_LOOK } from './standard';

export interface LookContextValue {
  /** What everybody sees. */
  look: AdminLook;
  /** What this person has chosen on top. */
  mine: Mine;
  /** ?plain=1: the original design in this tab. */
  plain: boolean;
  setMine: (change: Partial<Mine>) => void;
  /** After a new look was saved: shows it in this window without a reload. */
  setLook: (look: AdminLook, css: string) => void;
}
const LookContext = createContext<LookContextValue | null>(null);

export function useLook(): LookContextValue {
  const context = use(LookContext);
  if (!context) throw new Error('useLook needs <LookProvider>');
  return context;
}

/** Shows everything inside in another look, for the preview of the designer. Colours come from the style sheet around it. */
export function LookOverride({ look, children }: { look: AdminLook; children: ReactNode }) {
  const outer = useLook();
  return <LookContext value={useMemo(() => ({ ...outer, look, plain: false }), [outer, look])}>{children}</LookContext>;
}

const never = () => () => {};

/** Look of the panel for everybody plus the choices of the person who is signed in. lookScript() does the first paint. */
export function LookProvider({ look: first, children }: { look: AdminLook; children: ReactNode }) {
  const { me } = useSession();
  const [look, setSaved] = useState(first);
  const [mine, setOwn] = useState(NOTHING_OF_MINE);
  const plain = useSyncExternalStore(never, () => 'plain' in document.documentElement.dataset, () => false);
  const shown = plain ? STANDARD_LOOK : look;
  const own = plain ? NOTHING_OF_MINE : mine;
  const density = own.density ?? shown.density;

  useLayoutEffect(() => setOwn({ ...NOTHING_OF_MINE, ...readStored<Partial<Mine> | null>(MINE_KEY, null) }), []);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.density = density;
    return () => {
      delete root.dataset.density;
    };
  }, [density]);

  const person = me?.user.id;
  useEffect(() => {
    if (!person) return;
    // The choice of this person from another computer. Without an answer, the one stored here stays.
    adminApi.get<AdminLookState>('/look').then(
      (state) => {
        setSaved(state.look);
        setOwn(state.mine);
        writeStored(MINE_KEY, state.mine);
      },
      () => {},
    );
  }, [person]);

  const setMine = useCallback(
    (change: Partial<Mine>) => {
      const next = { ...mine, ...change };
      setOwn(next);
      writeStored(MINE_KEY, next);
      adminApi.put('/look/mine', next).catch(() => {});
    },
    [mine],
  );
  const setLook = useCallback((next: AdminLook, css: string) => {
    setSaved(next);
    const style = document.getElementById(LOOK_STYLE);
    if (style) style.textContent = css;
  }, []);

  const value = useMemo(() => ({ look: shown, mine: own, plain, setMine, setLook }), [shown, own, plain, setMine, setLook]);
  return <LookContext value={value}>{children}</LookContext>;
}
