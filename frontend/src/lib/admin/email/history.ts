import { useCallback, useState } from 'react';

const MAX_STEPS = 200;
const MERGE_MS = 1200;

interface History<T> {
  past: T[];
  now: T;
  future: T[];
  key: string | null;
  at: number;
}

export type Change<T> = T | ((now: T) => T);

/** A document with undo and redo. Changes with the same key in quick succession, like typing into one field, become one step. */
export function useHistory<T>(initial: T) {
  const [state, setState] = useState<History<T>>(() => ({ past: [], now: initial, future: [], key: null, at: 0 }));

  const set = useCallback((change: Change<T>, key: string | null = null) => {
    const at = Date.now();
    setState((s) => {
      const now = typeof change === 'function' ? (change as (now: T) => T)(s.now) : change;
      if (now === s.now) return s;
      const merges = key !== null && key === s.key && at - s.at < MERGE_MS;
      return { past: merges ? s.past : [...s.past, s.now].slice(-MAX_STEPS), now, future: [], key, at };
    });
  }, []);

  const undo = useCallback(() => setState((s) => (s.past.length ? { past: s.past.slice(0, -1), now: s.past.at(-1) as T, future: [s.now, ...s.future], key: null, at: 0 } : s)), []);
  const redo = useCallback(() => setState((s) => (s.future.length ? { past: [...s.past, s.now], now: s.future[0] as T, future: s.future.slice(1), key: null, at: 0 } : s)), []);
  /** Starts again with this document, without a way back. */
  const reset = useCallback((now: T) => setState({ past: [], now, future: [], key: null, at: 0 }), []);

  return { value: state.now, set, undo, redo, reset, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}

export const isSame = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
