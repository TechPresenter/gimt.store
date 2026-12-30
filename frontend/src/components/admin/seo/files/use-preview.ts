'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/admin/api';
import { ApiError, errorMessage } from '@/lib/api-client';

const PAUSE = 500;

/** The preview has no fields to mark, so it says what is wrong with the first one. */
const problemOf = (error: unknown) => (error instanceof ApiError && Object.values(error.fields)[0]) || errorMessage(error);

/** Asks the server what unsaved values would look like, shortly after the last change. Keeps the last good answer while values are incomplete. Pass null not to ask. */
export function usePreview<T>(path: string | null, body: object, first: T | null): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: first, error: null });
  const text = JSON.stringify(body);
  const [asked, setAsked] = useState(first ? text : '');

  useEffect(() => {
    if (!path || text === asked) return;
    let current = true;
    const timer = setTimeout(() => {
      adminApi.post<T>(path, JSON.parse(text)).then(
        (data) => current && (setState({ data, error: null }), setAsked(text)),
        (error: unknown) => current && setState(({ data }) => ({ data, error: problemOf(error) })),
      );
    }, PAUSE);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [path, text, asked]);

  // Back at the last good values there is nothing left to complain about.
  return text === asked ? { data: state.data, error: null } : state;
}
