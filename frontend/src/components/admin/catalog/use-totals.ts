'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '@/lib/admin/api';
import { toQuery } from '@/lib/query';

/** How many rows a list has for each value of one filter, for the numbers on filter tabs. */
export function useTotals(path: string, filter: string, values: readonly string[]) {
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [version, setVersion] = useState(0);
  const key = values.join();

  useEffect(() => {
    let current = true;
    Promise.all(key.split(',').map(async (value) => [value, (await adminApi.list<unknown>(path + toQuery({ [filter]: value, per_page: 1 }))).meta.total] as const))
      .then((entries) => current && setTotals(Object.fromEntries(entries)))
      // The tabs work without numbers.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [path, filter, key, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { totals, reload };
}
