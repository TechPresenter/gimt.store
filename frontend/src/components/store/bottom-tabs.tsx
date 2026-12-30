'use client';

import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/providers/auth';
import { useCart } from '@/components/providers/cart';
import { useWishlist } from '@/components/providers/wishlist';
import { CountBadge } from '@/components/ui/badge';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import type { Tab } from '@/lib/floating';
import { Tx, useT } from '@/lib/i18n';
import { loginUrl, routes } from '@/lib/urls';

/** Row of buttons for the thumb at the bottom edge. Larger text grows only as far as five names have room. `className` hides it on the other devices. */
export function BottomTabs({ tabs, className }: { tabs: Tab[]; className: string | null }) {
  const t = useT();
  const pathname = usePathname();
  const { user } = useAuth();
  const counts = { cart: useCart().count, wishlist: useWishlist().count };
  const isAt = (url: string) => (url === '/' ? pathname === '/' : pathname === url || pathname.startsWith(`${url}/`) || (url === routes.categories && pathname.startsWith('/category/')));
  return (
    <nav aria-label={t('header.menu')} data-edit="floating:tabs" className={cn('fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_color-mix(in_srgb,var(--color-brand-900)_6%,transparent)]', className)}>
      <ul className="mx-auto grid max-w-3xl auto-cols-fr grid-flow-col">
        {tabs.map(({ id, at, label, url, icon, badge }) => {
          // Guests come to the sign-in page and back to where they were.
          const href = url === routes.account && !user ? loginUrl(pathname) : url;
          const active = isAt(href.replace(/\?.*$/, ''));
          return (
            <li key={id}>
              <SmartLink href={href} data-field={`sticky.tabs.items.${at}`} aria-current={active ? 'page' : undefined} className={cn('flex h-(--tabbar) flex-col items-center justify-center gap-1 [font-size:min(calc(11px*var(--fs,1)),max(11px,3.1vw))] font-semibold', active ? 'text-brand-700 [&_svg]:stroke-[2.4]' : 'text-ink-600')}>
                <span className="relative">
                  {icon}
                  {badge && <CountBadge count={counts[badge]} className="absolute -top-1.5 left-3.5" />}
                </span>
                <span className="max-w-full truncate px-1">
                  <Tx field={`sticky.tabs.items.${at}.label`}>{label}</Tx>
                </span>
              </SmartLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
