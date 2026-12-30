'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, errorMessage, isAbort } from './api-client';
import { toQuery, type Query } from './query';

interface ApiState<T, M> {
  key: string | null;
  data: T | null;
  meta: M | null;
  error: ApiError | null;
}

/**
 * GET in a client component. Pass null to wait (e.g. until the visitor is signed in).
 * Old data stays visible while a new query loads; `loading` is true meanwhile.
 */
export function useApi<T, M = unknown>(path: string | null, query?: Query) {
  const key = path && path + toQuery(query);
  const [state, setState] = useState<ApiState<T, M>>({ key: null, data: null, meta: null, error: null });
  const [version, setVersion] = useState(0);
  const isQuiet = useRef(false);

  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const quiet = isQuiet.current;
    isQuiet.current = false;
    api
      .getWithMeta<T, M>(key, { signal: controller.signal, quiet })
      .then(({ data, meta }) => setState({ key, data, meta, error: null }))
      .catch((error: unknown) => {
        if (isAbort(error)) return;
        setState((s) => ({ ...s, key, error: error instanceof ApiError ? error : new ApiError(0, 'unknown', errorMessage(error)) }));
      });
    return () => controller.abort();
  }, [key, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  /** For timers: asks again without counting as activity in the admin panel. */
  const reloadQuietly = useCallback(() => {
    isQuiet.current = true;
    reload();
  }, [reload]);
  /** Replace the data locally, e.g. with the response of a PATCH. */
  const setData = useCallback((data: T) => setState((s) => ({ ...s, data })), []);

  return { data: state.data, meta: state.meta, error: state.key === key ? state.error : null, loading: !!key && state.key !== key, reload, reloadQuietly, setData };
}

/** Runs a mutation with pending state and field errors. `run` resolves to undefined when it failed. */
export function useSubmit<A extends unknown[], R>(action: (...args: A) => Promise<R>, onSuccess?: (result: R) => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const latest = useRef({ action, onSuccess });
  useEffect(() => {
    latest.current = { action, onSuccess };
  });

  const run = useCallback(async (...args: A): Promise<R | undefined> => {
    setPending(true);
    setError(null);
    try {
      const result = await latest.current.action(...args);
      latest.current.onSuccess?.(result);
      return result;
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError(0, 'unknown', errorMessage(cause)));
      return undefined;
    } finally {
      setPending(false);
    }
  }, []);

  const reset = useCallback(() => setError(null), []);
  return { run, pending, error, fields: error?.fields ?? {}, reset };
}
