'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchAll } from '@/lib/admin/csv';
import { ApiError, errorMessage } from '@/lib/api-client';

/** One record of a list that has no address of its own, such as /cms/posts. Works with <Loaded>. */
export function useListedRecord<T extends { id: number }>(path: string, id: number) {
  const [state, setState] = useState<{ data: T | null; error: ApiError | null }>({ data: null, error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    fetchAll<T>(path, {})
      .then((rows) => {
        const data = rows.find((row) => row.id === id) ?? null;
        if (current) setState({ data, error: data ? null : new ApiError(404, 'not_found', 'It may have been deleted.') });
      })
      .catch((cause: unknown) => current && setState({ data: null, error: cause instanceof ApiError ? cause : new ApiError(0, 'unknown', errorMessage(cause)) }));
    return () => {
      current = false;
    };
  }, [path, id, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
