'use client';

import { BookOpenCheck, CircleUserRound, FileText, Heart, LogOut, MapPin, MessageSquareText, Package, UserRoundPen, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { useAuth, useRequireAuth } from '@/components/providers/auth';
import { useFeatures } from '@/components/providers/features';
import { useToast } from '@/components/providers/toast';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { pathIsOn } from '@/lib/design/features';
import { useSubmit } from '@/lib/use-api';
import { routes } from '@/lib/urls';
import { LoadError } from './load-error';

const LINKS: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: routes.account, label: 'Overview', Icon: CircleUserRound },
  { href: routes.orders, label: 'Orders', Icon: Package },
  { href: routes.library, label: 'My e-books', Icon: BookOpenCheck },
  { href: routes.addresses, label: 'Addresses', Icon: MapPin },
  { href: routes.profile, label: 'Profile and password', Icon: UserRoundPen },
  { href: routes.accountReviews, label: 'My reviews', Icon: MessageSquareText },
  { href: routes.accountQuotes, label: 'Bulk quotes', Icon: FileText },
  { href: routes.wishlist, label: 'Wishlist', Icon: Heart },
];

/** Navigation of the account area. Guests are sent to sign in; the page mounts once the customer is known. */
export function AccountShell({ children }: { children: ReactNode }) {
  const user = useRequireAuth();
  const { logout, error, refresh } = useAuth();
  const toast = useToast();
  const pathname = usePathname();
  const features = useFeatures();
  const nav = useRef<HTMLElement>(null);

  // On phones the links are one scrolling row: keep the open page in view.
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>('[aria-current]');
    if (link) nav.current?.scrollTo({ left: link.offsetLeft - (nav.current.clientWidth - link.offsetWidth) / 2 });
  }, [pathname]);

  const signOut = useSubmit(() => logout().catch((error: unknown) => toast.error(errorMessage(error))));

  const item = 'flex shrink-0 items-center gap-2.5 text-sm font-semibold transition-colors max-lg:min-h-10 max-lg:rounded-full max-lg:border max-lg:px-4 lg:min-h-11 lg:rounded-[10px] lg:px-3.5';
  return (
    <div data-clarity-mask="true" className="min-h-[60vh] bg-soft">
      <div className="container-page grid items-start gap-5 py-5 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-7 lg:py-8">
        <Card flush className="max-lg:contents lg:sticky lg:top-32">
          <div className="flex items-center gap-3 border-b border-line p-4 max-lg:hidden">
            <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-btn text-lg font-bold text-btn-ink">
              {user?.name.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              {user ? <p className="truncate font-semibold text-ink-900">{user.name}</p> : <Skeleton className="h-4 w-28" />}
              <p className="truncate text-xs text-ink-500">{user?.email}</p>
            </div>
          </div>
          <nav ref={nav} aria-label="Account" className="scrollbar-none relative -mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 md:-mx-6 md:px-6 lg:mx-0 lg:flex-col lg:gap-0.5 lg:p-2">
            {LINKS.filter(({ href }) => pathIsOn(features, href)).map(({ href, label, Icon }) => {
              const active = href === routes.account ? pathname === href : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(item, active ? 'bg-brand-600 text-on-brand max-lg:border-brand-600' : 'text-ink-600 hover:text-brand-700 max-lg:border-line max-lg:bg-surface lg:hover:bg-brand-50')}
                >
                  <Icon size={18} aria-hidden />
                  {label}
                </Link>
              );
            })}
            <button type="button" onClick={() => void signOut.run()} disabled={signOut.pending} className={cn(item, 'text-rose-ink hover:bg-rose-soft max-lg:border-line max-lg:bg-surface')}>
              <LogOut size={18} aria-hidden />
              Sign out
            </button>
          </nav>
        </Card>
        <div className="min-w-0">
          {user ? (
            children
          ) : error ? (
            <LoadError error={error} onRetry={() => void refresh()} />
          ) : (
            <div role="status" aria-label="Loading your account" className="space-y-4">
              <Skeleton className="h-8 w-52" />
              <Skeleton className="h-28 rounded-card" />
              <Skeleton className="h-64 rounded-card" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function AccountHeading({ title, text, action }: { title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl">{title}</h1>
        {text && <p className="mt-0.5 text-ink-500">{text}</p>}
      </div>
      {action}
    </div>
  );
}
