'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { LockKeyhole } from 'lucide-react';
import { RouteProgress } from '@/components/store/route-progress';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Spinner } from '@/components/ui/spinner';
import { IdleProvider } from '@/lib/admin/idle';
import { LookProvider } from '@/lib/admin/look/context';
import { navItemOf, visibleNav } from '@/lib/admin/nav';
import { AdminSessionProvider, LOGIN_PATH, useAdmin, useSession } from '@/lib/admin/session';
import type { AdminLook } from '@/types/appearance';
import { ConfirmProvider } from '../kit/confirm';
import { ErrorState } from '../kit/states';
import { SetupPage } from '../profile/setup-page';
import { AdminShell } from './admin-shell';

/** The design studio and its preview have bars of their own. */
const FULL_SCREEN = ['/admin/design', '/admin/design/preview'];

/** Everything around the admin pages: session, look, dialogs, and the frame once someone is signed in. */
export function AdminApp({ look, children }: { look: AdminLook; children: ReactNode }) {
  return (
    <AdminSessionProvider>
      <LookProvider look={look}>
        <ConfirmProvider>
          <RouteProgress />
          <Guard>{children}</Guard>
        </ConfirmProvider>
      </LookProvider>
    </AdminSessionProvider>
  );
}

function Guard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { me, error, refresh } = useSession();
  if (pathname === LOGIN_PATH) return children;
  if (me) {
    const page = <PageAccess path={pathname}>{children}</PageAccess>;
    const must = me.security?.must;
    return (
      // Another person in the same window starts afresh.
      <IdleProvider key={me.user.id}>
        {must ? <SetupPage key={must} must={must} /> : FULL_SCREEN.includes(pathname) ? <main className="min-h-dvh bg-panel">{page}</main> : <AdminShell>{page}</AdminShell>}
      </IdleProvider>
    );
  }
  return (
    <main className="flex min-h-dvh items-center justify-center bg-panel">
      {error ? <ErrorState message={error} onRetry={refresh} /> : <Spinner size={34} label="Loading the admin panel" />}
    </main>
  );
}

/** The API refuses these calls anyway; this shows a clear page instead of errors. */
function PageAccess({ path, children }: { path: string; children: ReactNode }) {
  const { can, user } = useAdmin();
  const router = useRouter();
  const rule = navItemOf(path);
  const allowed = !rule || can(rule.resource, rule.level);
  // The dashboard, or the first page of the menu for a role without it.
  const start = visibleNav(user.permissions)[0]?.items[0];
  const elsewhere = !allowed && path === '/admin' ? start?.href : undefined;
  useEffect(() => {
    if (elsewhere) router.replace(elsewhere);
  }, [elsewhere, router]);
  if (allowed) return children;
  if (elsewhere) return null;
  return (
    <Card>
      <h1 className="sr-only">No access</h1>
      <EmptyState icon={<LockKeyhole />} title="You do not have access to this page" text={`Your role is ${user.role_label}. Ask a super admin if you need this area for your work.`} action={start && <Button href={start.href}>Go to {start.label}</Button>} />
    </Card>
  );
}
