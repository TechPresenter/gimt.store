'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '@/components/providers/auth';
import { safeNext } from '@/lib/urls';

/** Around the sign-in and register forms: sends members on to `next`, right after signing in or when they already are. */
export function MemberRedirect({ next, children }: { next?: string; children: ReactNode }) {
  const router = useRouter();
  const { status } = useAuth();
  const isMember = status === 'member';
  useEffect(() => {
    if (isMember) router.replace(safeNext(next));
  }, [isMember, next, router]);
  return <div inert={isMember}>{children}</div>;
}
