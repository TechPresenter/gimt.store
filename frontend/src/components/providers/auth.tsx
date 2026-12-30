'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AuthState, User } from '@/types/api';
import { track } from '@/lib/analytics';
import { api, errorMessage, session, UNAUTHENTICATED_EVENT } from '@/lib/api-client';
import { loginUrl } from '@/lib/urls';
import { useToast } from './toast';

export interface RegisterInput {
  name: string;
  email: string;
  phone: string;
  password: string;
  marketing_opt_in?: boolean;
}

interface AuthContextValue {
  user: User | null;
  /** "loading" until /auth/me answers. */
  status: 'loading' | 'guest' | 'member';
  /** Set while "loading" when /auth/me did not answer several times; offer refresh(). */
  error: string | null;
  /** Last answer of /auth/me, login or register; Cart and Wishlist start from it. */
  state: AuthState | null;
  /** Rejects with ApiError; use inside useSubmit. */
  login: (input: { email: string; password: string; remember?: boolean }) => Promise<AuthState>;
  register: (input: RegisterInput) => Promise<AuthState>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  /** After PATCH /account. */
  setUser: (user: User) => void;
  /** Goes to /login and comes back to `next` (default: this page) afterwards. */
  openLogin: (next?: string) => void;
}

const GUEST: AuthState = { user: null, cart_count: 0, wishlist_ids: [] };
/** Pauses before /auth/me is asked again after a failure. */
const RETRY_MS = [1000, 3000, 6000];
const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = use(AuthContext);
  if (!context) throw new Error('useAuth needs <AuthProvider>');
  return context;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const toast = useToast();
  const [state, setState] = useState<AuthState | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Counts what changed the state, so that a slow /auth/me cannot undo a sign-in. */
  const version = useRef(0);

  const show = useCallback((next: AuthState) => {
    version.current++;
    session.signedIn = !!next.user;
    setState(next);
  }, []);

  /** Only an answer makes somebody a guest: a request that got lost says nothing about the session. */
  const refresh = useCallback(async () => {
    const mine = ++version.current;
    setError(null);
    for (let attempt = 0; mine === version.current; attempt++) {
      try {
        const next = await api.get<AuthState>('/auth/me');
        if (mine === version.current) show(next);
      } catch (cause) {
        const pause = RETRY_MS[attempt];
        if (pause === undefined) return setError(errorMessage(cause));
        await new Promise((resolve) => setTimeout(resolve, pause));
      }
    }
  }, [show]);

  useEffect(() => {
    void refresh();
    return () => void version.current++;
  }, [refresh]);

  // The connection or the visitor came back: ask again without a click.
  useEffect(() => {
    if (!error) return;
    const again = () => void refresh();
    window.addEventListener('online', again);
    window.addEventListener('focus', again);
    return () => {
      window.removeEventListener('online', again);
      window.removeEventListener('focus', again);
    };
  }, [error, refresh]);

  useEffect(() => {
    const onExpired = () => {
      // Guests get a 401 too, for example for a wrong password.
      if (!session.signedIn) return;
      show(GUEST);
      // An account page is about to be left for the login page: note now where to come back to.
      const url = loginUrl(location.pathname + location.search);
      toast.info('You have been signed out. Sign in to see your cart and orders again.', { label: 'Sign in', onClick: () => router.push(url) });
    };
    window.addEventListener(UNAUTHENTICATED_EVENT, onExpired);
    return () => window.removeEventListener(UNAUTHENTICATED_EVENT, onExpired);
  }, [router, show, toast]);

  const actions = useMemo(
    () => ({
      async login(input: { email: string; password: string; remember?: boolean }) {
        const next = await api.post<AuthState>('/auth/login', input);
        show(next);
        track('login');
        return next;
      },
      async register(input: RegisterInput) {
        const next = await api.post<AuthState>('/auth/register', input);
        show(next);
        track('sign_up');
        return next;
      },
      async logout() {
        await api.post('/auth/logout');
        // A full page load drops every cached order, address and e-book of the previous person.
        location.assign('/');
      },
      setUser: (user: User) => setState((current) => ({ ...(current ?? GUEST), user })),
      openLogin: (next?: string) => router.push(loginUrl(next ?? location.pathname + location.search)),
    }),
    [router, show],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user: state?.user ?? null, status: !state ? 'loading' : state.user ? 'member' : 'guest', error: state ? null : error, state, refresh, ...actions }),
    [state, error, refresh, actions],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

/** For pages that need an account: sends guests to /login?next=… and returns the user once known. */
export function useRequireAuth(): User | null {
  const { user, status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    // Not push: Back would open this page again, which sends the visitor to the login page once more.
    if (status === 'guest') router.replace(loginUrl(pathname + location.search));
  }, [status, router, pathname]);
  return user;
}
