'use client';

import { UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, use, useMemo, type ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import type { OwnProfile } from '@/types/security';
import { PageHeader } from '../kit/page-header';
import { Loaded } from '../kit/states';
import { TabRow } from '../kit/tab-row';
import { partAt, PARTS } from './parts';

interface ProfileContextValue {
  profile: OwnProfile;
  setProfile: (profile: OwnProfile) => void;
  reload: () => void;
}
const ProfileContext = createContext<ProfileContextValue | null>(null);

export function useProfile(): ProfileContextValue {
  const context = use(ProfileContext);
  if (!context) throw new Error('useProfile needs <ProfileFrame>');
  return context;
}

/** "My profile": the list of its parts, and the account they all show. It stays while the parts change. */
export function ProfileFrame({ children }: { children: ReactNode }) {
  const active = partAt(usePathname())?.key ?? '';
  const { reload, setData, ...state } = useAdminData<OwnProfile>('/profile');
  const { data } = state;
  const value = useMemo(() => data && { profile: data, setProfile: setData, reload }, [data, setData, reload]);
  return (
    <>
      <PageHeader title="My profile" icon={UserRound} />
      <TabRow card label="Parts of your profile" active={active} tabs={PARTS.map(({ key, href, short, icon: Icon }) => ({ key, href, label: short, icon: <Icon size={17} aria-hidden /> }))} className="mb-4 lg:hidden" />
      <div className="grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)]">
        <nav aria-label="Parts of your profile" className="rounded-panel border border-panel-line bg-surface p-2.5 shadow-card max-lg:hidden">
          <ul className="grid gap-1">
            {PARTS.map(({ key, href, label, icon: Icon }) => (
              <li key={key}>
                <Link href={href} aria-current={key === active ? 'page' : undefined} className={cn('flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[14.5px] font-medium transition-colors', key === active ? 'bg-linear-100 from-active to-active-to font-semibold text-on-active' : 'text-ink-900 hover:bg-soft')}>
                  <Icon size={19} strokeWidth={1.9} aria-hidden className={cn('shrink-0', key !== active && 'text-accent')} />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid min-w-0 gap-5">
          <Loaded of={{ ...state, reload }} skeleton={<Skeleton className="h-96 rounded-panel" />}>
            {() => <ProfileContext value={value}>{children}</ProfileContext>}
          </Loaded>
        </div>
      </div>
    </>
  );
}
