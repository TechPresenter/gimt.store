'use client';

import { usePathname } from 'next/navigation';
import { navItemOf, visibleNav } from '@/lib/admin/nav';
import { useAdmin } from '@/lib/admin/session';
import { TabRow } from '../kit/tab-row';

/**
 * The pages of a section as tabs, below the heading of each of them. Not on a single record such as one order, which has its
 * own way back, and not in Appearance, which has a row of its own.
 */
export function SectionTabs() {
  const pathname = usePathname();
  const { user, counts } = useAdmin();
  const href = navItemOf(pathname)?.href;
  const group = visibleNav(user.permissions).find(({ items }) => items.some((item) => item.href === href));
  if (!href || !group || group.key === 'appearance' || group.items.length < 2) return null;
  // The parts of an SEO page have addresses of their own.
  if (pathname !== href && group.key !== 'seo') return null;
  const tabs = group.items.map(({ href: to, label, short, icon: Icon, count }) => ({ key: to, href: to, label: short ?? label, icon: <Icon size={17} aria-hidden />, count: count && counts[count] }));
  return <TabRow card label={`${group.label} pages`} active={href} tabs={tabs} className="mb-5" />;
}
