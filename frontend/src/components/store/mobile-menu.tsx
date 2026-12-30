'use client';

import { ChevronDown, CircleHelp, Package, Sparkles, Target, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type ReactNode } from 'react';
import { useAuth } from '@/components/providers/auth';
import { useFeature } from '@/components/providers/features';
import { Drawer } from '@/components/ui/overlay';
import { SmartLink } from '@/components/ui/smart-link';
import { useT } from '@/lib/i18n';
import type { MenuData, MenuLink } from '@/lib/menu';
import { loginUrl, routes } from '@/lib/urls';

interface MobileMenuProps {
  menu: MenuData;
  open: boolean;
  onClose: () => void;
  showTrack: boolean;
  showHelp: boolean;
}

/** Menu drawer, below 1024 px and on every window with the compact header: categories as an accordion, then exams, collections and the other links of the menu. */
export function MobileMenu({ menu, open, onClose, showTrack, showHelp }: MobileMenuProps) {
  const t = useT();
  const { user } = useAuth();
  const canRegister = useFeature('registration').isOn;
  const pathname = usePathname();
  const lastPath = useRef(pathname);

  useEffect(() => {
    if (lastPath.current !== pathname) onClose();
    lastPath.current = pathname;
  }, [pathname, onClose]);

  const groups: { key: string; title: string; icon: ReactNode; url: string; links: MenuLink[] }[] = [
    ...menu.categories.map((c) => ({
      key: c.slug,
      title: t.nameOf(c.slug, c.name),
      icon: c.icon,
      url: c.url,
      links: c.children,
    })),
    { key: 'exams', title: t('nav.popularExams'), icon: <Target aria-hidden />, url: routes.exams, links: menu.exams },
    { key: 'collections', title: t('nav.collections'), icon: <Sparkles aria-hidden />, url: routes.collections, links: menu.collections },
  ].filter(({ key, links }) => links.length > 0 || (key !== 'exams' && key !== 'collections'));
  const services: { key: string; label: string; href: string; icon: ReactNode; className: string }[] = [
    ...menu.items
      .filter((item) => item.links.length === 0)
      .map(({ id, label, url, icon, highlight }) => ({ key: id, label: t.text(label), href: url, icon, className: highlight ? 'text-rose' : 'text-ink-900' })),
    ...(menu.button ? [{ key: 'button', label: t.text(menu.button.label), href: menu.button.url, icon: menu.button.icon, className: 'text-brand-800' }] : []),
    ...(showTrack ? [{ key: 'track', label: t('header.track'), href: routes.trackOrder, icon: <Package aria-hidden />, className: 'text-ink-900' }] : []),
    ...(showHelp ? [{ key: 'help', label: t('footer.help'), href: routes.help, icon: <CircleHelp aria-hidden />, className: 'text-ink-900' }] : []),
  ];

  return (
    <Drawer open={open} onClose={onClose} side="left" title={t('nav.categories')}>
      <div className="-mx-2">
        <Link href={user ? routes.account : loginUrl(pathname)} onClick={onClose} className="mb-3 flex min-h-12 items-center gap-3 rounded-xl bg-btn px-4 font-semibold text-btn-ink btn-ring">
          <User size={20} aria-hidden />
          {user ? <span data-clarity-mask="true">{t('account.hello', { name: user.name.split(' ')[0] ?? user.name })}</span> : t(canRegister ? 'header.signIn' : 'header.signInOnly')}
        </Link>
        <ul className="divide-y divide-line">
          {groups.map((group) => (
            <li key={group.key}>
              <details name="mobile-menu" className="accordion-item group">
                <summary className="flex min-h-12 list-none items-center gap-3 px-2 text-sm font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
                  <span className="text-brand-600 [&>svg]:size-5">{group.icon}</span>
                  <span className="flex-1">{group.title}</span>
                  <ChevronDown size={18} aria-hidden className="text-ink-500 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <ul className="pb-2.5 pl-10">
                  {group.links.map((link) => (
                    <li key={link.slug}>
                      <Link href={link.url} prefetch={false} onClick={onClose} className="flex min-h-10 items-center text-sm text-ink-600">
                        {t.nameOf(link.slug, link.name)}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link href={group.url} prefetch={false} onClick={onClose} className="flex min-h-10 items-center text-sm font-semibold text-brand-700">
                      {t('common.viewAll')}
                    </Link>
                  </li>
                </ul>
              </details>
            </li>
          ))}
        </ul>
        <ul className="mt-3 space-y-1 border-t border-line pt-3">
          {services.map(({ key, label, href, icon, className }) => (
            <li key={key}>
              <SmartLink href={href} onClick={onClose} className={`flex min-h-11 items-center gap-3 px-2 text-sm font-semibold ${className}`}>
                <span className="flex size-5 items-center justify-center *:size-5 *:rotate-0">{icon}</span>
                {label}
              </SmartLink>
            </li>
          ))}
        </ul>
      </div>
    </Drawer>
  );
}
