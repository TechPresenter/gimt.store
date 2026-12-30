'use client';

import { useEffect } from 'react';
import type { Query } from '@/lib/query';
import { useApi } from '@/lib/use-api';
import { reportRefusal } from './api';

/** useApi for /admin paths: useAdminData<AdminOrderDetail>(`/orders/${id}`). Pass null to wait. */
export function useAdminData<T, M = unknown>(path: string | null, query?: Query) {
  const state = useApi<T, M>(path && `/admin${path}`, query);
  const { error } = state;
  useEffect(() => reportRefusal(error), [error]);
  return state;
}
