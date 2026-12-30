'use client';

import { useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { SavedReport } from '@/types/analytics';
import { Builder } from './builder';
import { fromParams } from './config';
import { Library } from './library';

/** With a report in the address the builder, else the saved and the ready-made ones. */
export function ReportsPage() {
  const address = useSearchParams().toString();
  const [config, id] = useMemo(() => {
    const params = new URLSearchParams(address);
    return [fromParams(params), Number(params.get('report')) || null] as const;
  }, [address]);
  const saved = useAdminData<SavedReport[]>('/analytics/reports');
  return config ? <Builder key={id} config={config} id={id} saved={saved} /> : <Library saved={saved} />;
}
