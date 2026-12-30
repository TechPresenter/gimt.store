'use client';

import { Heart, Menu, Package, ShoppingCart, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Device, FloatingDesign, HeaderDesign, LayoutDesign } from '@/types/design';
import { useCart } from '@/components/providers/cart';
import { Feature, useFeature, useFeatureHere } from '@/components/providers/features';
import { useWishlist } from '@/components/providers/wishlist';
import { CountBadge } from '@/components/ui/badge';
import { IconButton } from '@/components/ui/button';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { deviceNow } from '@/lib/design/devices';
import { barStyle } from '@/lib/design/paint';
import { useT } from '@/lib/i18n';
import type { MenuData } from '@/lib/menu';
import { routes } from '@/lib/urls';
import { AccountMenu } from './account-menu';
import { MobileMenu } from './mobile-menu';
import { NavBar } from './nav-bar';
import { SearchBox } from './search-box';

interface HeaderLinkProps {
  href: string;
  label: string;
  Icon: LucideIcon;
  count?: number;
  /** Runs instead of the link unless it answers false. */
  onClick?: () => boolean;
  className?: string;
}

function HeaderLink({ href, label, Icon, count, onClick, className }: HeaderLinkProps) {
  return (
    <Link
      href={href}
      title={label}
      data-progress={onClick && 'off'}
      aria-label={count === undefined ? label : `${label} (${count})`}
      onClick={(e) => {
        if (!onClick || e.metaKey || e.ctrlKey || e.shiftKey) return;
        if (onClick()) e.preventDefault();
      }}
      className={cn('group relative flex h-10 items-center gap-1.5 text-[11.5px] font-semibold whitespace-nowrap max-xl:w-10 max-xl:justify-center', className)}
    >
      <Icon size={23} strokeWidth={1.9} aria-hidden className="shrink-0 transition-colors group-hover:text-(--bar-hover,var(--color-brand-600))" />
      <span className="group-hover:text-(--bar-hover,var(--color-brand-700)) max-xl:sr-only">{label}</span>
      {count !== undefined && <CountBadge count={count} showZero className="absolute top-0 left-6 max-xl:left-5 xl:-top-1" />}
    </Link>
  );
}

const LOGO = 'h-(--logo-sm) w-auto max-w-[60vw] object-contain object-left lg:h-(--logo-lg) lg:max-w-[320px] 2xl:h-(--logo)';

const PLAIN = { color: 'var(--color-surface)', from: 'var(--color-surface)', to: 'var(--color-surface)' };
const plain = (color: string) => ({ type: 'color' as const, color, from: null, to: null, angle: 0, image: null, overlay: null, overlay_opacity: 0 });

type Sticky = FloatingDesign['sticky']['header'];
/** The header stays at the top edge, below bars that stay there too. */
const STAYS: Record<Device, string> = {
  desktop: 'lg:sticky lg:top-(--top-h,0px) lg:data-away:-translate-y-[calc(100%+var(--top-h,0px)+4px)]',
  tablet: 'md:max-lg:sticky md:max-lg:top-(--top-h,0px) md:max-lg:data-away:-translate-y-[calc(100%+var(--top-h,0px)+4px)]',
  phone: 'max-md:sticky max-md:top-(--top-h,0px) max-md:data-away:-translate-y-[calc(100%+var(--top-h,0px)+4px)]',
};
const DEVICES: Device[] = ['desktop', 'tablet', 'phone'];
/** Small movements of the finger do not count. */
const TURN_PX = 24;
const TOP_PX = 240;

/** For headers that go away on the way down and come back on the way up. <html data-head="away"> tells the rest of the page. */
function useAway(sticky: Sticky) {
  const [away, setAway] = useState(false);
  const show = useRef(() => {});
  const canHide = DEVICES.some((device) => sticky[device] === 'up');
  useEffect(() => {
    if (!canHide) return;
    const root = document.documentElement;
    let turn = window.scrollY;
    let isAway = false;
    function turnTo(next: boolean) {
      turn = window.scrollY;
      if (next === isAway) return;
      isAway = next;
      setAway(next);
      if (next) root.dataset.head = 'away';
      else delete root.dataset.head;
    }
    function onScroll() {
      const y = window.scrollY;
      if (Math.abs(y - turn) < TURN_PX && y > TOP_PX) return;
      turnTo(y > turn && y > TOP_PX && sticky[deviceNow()] === 'up');
    }
    show.current = () => turnTo(false);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      delete root.dataset.head;
    };
  }, [canHide, sticky]);
  return { away: away && canHide, show };
}

interface HeaderProps {
  header: Pick<HeaderDesign, 'logo' | 'logo_height' | 'background' | 'text' | 'search' | 'links' | 'menu'>;
  layout: LayoutDesign['header'];
  sticky: Sticky;
  menu: MenuData;
  storeName: string;
  tagline: string;
}

/** Logo, search, shortcuts and account, with the category navigation under them. */
export function Header({ header, layout, sticky, menu, storeName, tagline }: HeaderProps) {
  const t = useT();
  const cart = useCart();
  const wishlist = useWishlist();
  const [menuOpen, setMenuOpen] = useState(false);
  const { away, show } = useAway(sticky);
  const canBuy = useFeature('buying').isOn;
  const canSave = useFeature('wishlist').isOn;
  const canTrack = useFeature('order_tracking').isOn;
  const canRead = useFeature('help').isOn;
  const opensCart = useFeatureHere('mini_cart');
  const { logo, logo_height: height, links } = header;
  const isStacked = layout === 'stacked';
  const isCompact = layout === 'compact';
  // The designed 47 px are 40 px on small computers and 36 px on phones.
  const sizes = { '--logo': `${height}px`, '--logo-lg': `${Math.round(height * 0.851)}px`, '--logo-sm': `${Math.round(height * 0.766)}px`, '--row': `${Math.max(67, height + 20)}px` };

  return (
    <header
      data-edit="header"
      data-away={(away && !menuOpen) || undefined}
      onFocus={() => show.current()}
      className={cn('relative z-40 shadow-[0_1px_0_var(--color-line)]', ...DEVICES.map((device) => sticky[device] !== 'no' && STAYS[device]), DEVICES.some((device) => sticky[device] === 'up') && 'transition-transform duration-300')}
      style={{ ...barStyle(plain(header.background), header.text, PLAIN, true), ...sizes } as CSSProperties}
    >
      <div className={cn('container-shell flex flex-wrap items-center gap-x-2 gap-y-2 py-2 lg:h-(--row) lg:gap-x-6 lg:py-0', isStacked ? 'lg:grid lg:grid-cols-[1fr_auto_1fr]' : 'lg:flex-nowrap', layout === 'designed' && '2xl:gap-x-0')}>
        <IconButton label={t('header.menu')} icon={<Menu size={24} />} aria-haspopup="dialog" onClick={() => setMenuOpen(true)} className={cn('-ml-2 text-inherit', !isCompact && 'lg:hidden')} />
        <Link href="/" aria-label={`${storeName}: ${tagline}`} className={cn('shrink-0', layout === 'designed' && '2xl:mr-[100px]', isStacked && 'max-lg:mx-auto')}>
          <MediaImage src={logo} alt="" width={236} height={48} preload className={LOGO} />
        </Link>
        <Feature name="search">
          <SearchBox
            placeholder={header.search.placeholder}
            popular={header.search.popular}
            className={cn('order-last basis-full lg:min-w-0', isStacked ? 'lg:-order-1 lg:w-full lg:max-w-[380px]' : 'lg:order-none lg:flex-1 lg:basis-0', layout === 'designed' && '2xl:max-w-[614px]')}
          />
        </Feature>
        <nav aria-label={t('nav.account')} className={cn('ml-auto flex items-center lg:gap-1', isStacked ? 'max-lg:ml-0 xl:gap-4' : 'xl:gap-[18px]', layout === 'designed' && '2xl:ml-[64px]')}>
          {links.track && canTrack && <HeaderLink href={routes.trackOrder} label={t('header.track')} Icon={Package} className="max-sm:hidden" />}
          {links.wishlist && canSave && <HeaderLink href={routes.wishlist} label={t('header.wishlist')} Icon={Heart} count={wishlist.count} />}
          {links.cart && canBuy && (
            <HeaderLink
              href={routes.cart}
              label={t('header.cart')}
              Icon={ShoppingCart}
              count={cart.count}
              onClick={() => {
                if (opensCart) cart.setDrawerOpen(true);
                return opensCart;
              }}
            />
          )}
          {isStacked && links.account && <Account />}
        </nav>
        {!isStacked && links.account && <Account className={layout === 'designed' ? 'xl:ml-1 2xl:ml-auto' : undefined} />}
      </div>
      {!isCompact && <NavBar menu={menu} design={header.menu} centred={isStacked} />}
      <MobileMenu menu={menu} open={menuOpen} onClose={() => setMenuOpen(false)} showTrack={links.track && canTrack} showHelp={canRead} />
    </header>
  );
}

const Account = ({ className }: { className?: string }) => (
  <div className={cn('max-lg:hidden', className)}>
    <AccountMenu />
  </div>
);
