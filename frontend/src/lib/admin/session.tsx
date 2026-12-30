'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, errorMessage, isAbort, isSignedOut } from '@/lib/api-client';
import { writeStored } from '@/lib/storage';
import { safeNext } from '@/lib/urls';
import { forgetStaff, rememberStaff } from '@/lib/visits/staff';
import type { AdminMe, AdminUser } from '@/types/admin';
import { ADMIN_EXPIRED_EVENT, ADMIN_SETUP_EVENT, adminApi } from './api';
import { hasPermission, type Level, type NavItem } from './nav';

export const LOGIN_PATH = '/admin/login';
/** Where idle.tsx notes for all windows how long the session lasts. It goes with the session. */
export const DEADLINE_KEY = 'gimt_admin_until';
/** Badge numbers are asked for again on navigation, but not more often than this. */
const REFRESH_AFTER = 30_000;
/** Several requests of a page may be refused at once because of a setup; one question about it is enough. */
const SETUP_AFTER = 2_000;

/** Only pages of the admin panel, so ?next= cannot lead anywhere else. */
export function adminNext(next: string | null): string {
  const path = safeNext(next, '/admin');
  return /^\/admin(?!\/login)([/?#]|$)/.test(path) ? path : '/admin';
}

interface SessionState {
  me: AdminMe | null;
  /** Set when the session could not be checked at all, e.g. the server is down. */
  error: string | null;
  /** Why somebody is at the sign-in page again, when it was not their own doing. */
  notice: string | null;
  signIn: (me: AdminMe) => void;
  logout: () => Promise<void>;
  /** The session is over: to the sign-in page, and from there back to this one. */
  leave: (notice?: string) => void;
  refresh: () => void;
}
const SessionContext = createContext<SessionState | null>(null);

export function useSession(): SessionState {
  const context = use(SessionContext);
  if (!context) throw new Error('useSession needs <AdminSessionProvider>');
  return context;
}

export function AdminSessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<AdminMe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const checkedAt = useRef(0);

  const refresh = useCallback(() => {
    checkedAt.current = Date.now();
    adminApi
      .get<AdminMe>('/me')
      .then((next) => {
        setMe(next);
        setError(null);
        rememberStaff();
      })
      // A 401 is handled by the event below; other failures matter only while nothing is on screen yet.
      .catch((cause: unknown) => !isAbort(cause) && !isSignedOut(cause) && setError(errorMessage(cause)));
  }, []);

  useEffect(() => {
    if (Date.now() - checkedAt.current > REFRESH_AFTER) refresh();
  }, [pathname, refresh]);

  const leave = useCallback(
    (reason?: string) => {
      writeStored(DEADLINE_KEY, null);
      setMe(null);
      if (reason) setNotice(reason);
      if (location.pathname !== LOGIN_PATH) router.replace(`${LOGIN_PATH}?next=${encodeURIComponent(location.pathname + location.search)}`);
    },
    [router],
  );

  useEffect(() => {
    const onExpired = () => leave();
    const onSetup = () => Date.now() - checkedAt.current > SETUP_AFTER && refresh();
    window.addEventListener(ADMIN_EXPIRED_EVENT, onExpired);
    window.addEventListener(ADMIN_SETUP_EVENT, onSetup);
    return () => {
      window.removeEventListener(ADMIN_EXPIRED_EVENT, onExpired);
      window.removeEventListener(ADMIN_SETUP_EVENT, onSetup);
    };
  }, [leave, refresh]);

  const signIn = useCallback((next: AdminMe) => {
    checkedAt.current = Date.now();
    setMe(next);
    setError(null);
    setNotice(null);
    rememberStaff();
  }, []);

  const logout = useCallback(async () => {
    await api.post('/admin/logout').catch((cause: unknown) => {
      if (!isSignedOut(cause)) throw cause;
    });
    forgetStaff();
    writeStored(DEADLINE_KEY, null);
    setNotice(null);
    setMe(null);
    router.replace(LOGIN_PATH);
  }, [router]);

  const value = useMemo(() => ({ me, error, notice, signIn, logout, leave, refresh }), [me, error, notice, signIn, logout, leave, refresh]);
  return <SessionContext value={value}>{children}</SessionContext>;
}

export interface AdminContext {
  user: AdminUser;
  counts: AdminMe['counts'];
  /** Maintenance mode: visitors only see the notice. */
  isShopClosed: boolean;
  /** can('orders') may look, can('orders', 'edit') may change. */
  can: (resource: NavItem['resource'], level?: Level) => boolean;
  /** Ask for the sidebar badges and the state of the shop again, e.g. after approving a review. */
  refresh: () => void;
  logout: () => Promise<void>;
}

/** The signed-in staff member. Works in everything inside the admin shell. */
export function useAdmin(): AdminContext {
  const { me, refresh, logout } = useSession();
  if (!me) throw new Error('useAdmin is only available inside the admin shell');
  return useMemo(
    () => ({ user: me.user, counts: me.counts, isShopClosed: me.shop_closed, can: (resource, level) => hasPermission(me.user.permissions, resource, level), refresh, logout }),
    [me, refresh, logout],
  );
}
