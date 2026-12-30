'use client';

import { ArrowUpRight, Ban, MonitorSmartphone, ShieldAlert, ShieldX } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Loaded } from '@/components/admin/kit/states';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { number } from '@/lib/format';
import type { SecurityOverview } from '@/types/security';
import { ChecksCard } from './checks-card';
import { SignInsCard } from './sign-ins-card';

export function SecurityOverviewPage() {
  const overview = useAdminData<SecurityOverview>('/security/overview');
  return (
    <>
      <PageHeader title="Security" />
      <Loaded of={overview} skeleton={<OverviewSkeleton />}>
        {(data) => (
          <div className="grid gap-4">
            <StatRow tiles>
              <Tile label="Signed in now" value={data.signed_in} icon={<MonitorSmartphone />} href="/admin/security/sessions" />
              <Tile label="Failed sign-ins, 24 h" value={data.failed_24h} icon={<ShieldX />} href="/admin/security/history?result=failed" />
              <Tile label="Open incidents" value={data.open_incidents} icon={<ShieldAlert />} href="/admin/security/incidents" />
              <Tile label="Blocked addresses" value={data.blocked_addresses} icon={<Ban />} href="/admin/security/addresses" />
            </StatRow>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <ChecksCard checks={data.checks} onChange={overview.setData} />
              <SignInsCard days={data.days} />
            </div>
          </div>
        )}
      </Loaded>
    </>
  );
}

const Tile = ({ label, value, icon, href }: { label: string; value: number; icon: ReactNode; href: string }) => (
  <Link href={href} className="group/tile relative rounded-panel transition duration-150 hover:-translate-y-0.5 hover:shadow-lift">
    <StatCard label={label} value={number(value)} icon={icon} className="h-full" />
    <ArrowUpRight size={18} aria-hidden className="absolute top-3 right-3 text-white opacity-0 transition-opacity group-hover/tile:opacity-100 group-focus-visible/tile:opacity-100" />
  </Link>
);

const OverviewSkeleton = () => (
  <div role="status" aria-label="Loading" className="grid gap-4">
    <Skeleton className="h-25 rounded-panel" />
    <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
      <Skeleton className="h-96 rounded-panel" />
      <Skeleton className="h-96 rounded-panel" />
    </div>
  </div>
);
