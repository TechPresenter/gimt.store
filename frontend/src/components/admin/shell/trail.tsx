'use client';

import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { NAV, navItemOf, OTHER_PAGES, visibleNav } from '@/lib/admin/nav';
import { useAdmin } from '@/lib/admin/session';
import { cn } from '@/lib/cn';

/** Where this page stands in the menu; on the dashboard a greeting. */
export function Trail({ path }: { path: string }) {
  const { user, can } = useAdmin();
  const href = navItemOf(path)?.href;
  // /admin/appearance shows the first page of its group.
  const group = NAV.find(({ key, items }) => items.some((item) => item.href === href) || href === `/admin/${key}`);
  const item = group?.items.find((each) => each.href === href) ?? group?.items[0];
  const other = OTHER_PAGES.find((each) => path === each.href || path.startsWith(`${each.href}/`));
  if (group?.key === 'dashboard') return <p className="truncate text-[19px] leading-tight font-bold tracking-[-0.01em] text-bar-ink">Welcome back, {user.name.split(' ')[0]}</p>;
  const here = other ?? item;
  if (!here) return null;
  // Only steps that this person may open; a group with one page is that page.
  const [first, second] = visibleNav(user.permissions).find(({ key }) => key === group?.key)?.items ?? [];
  const steps = [...(can('dashboard') ? [{ label: 'Dashboard', href: '/admin' }] : []), ...(group && first && second ? [{ label: group.label, href: first.href }] : []), here];
  return (
    <nav aria-label="Where you are">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm whitespace-nowrap text-bar-ink/70">
        {steps.map((step, i) => (
          <li key={i} className={cn('flex items-center gap-1.5', i === steps.length - 1 ? 'min-w-0' : 'shrink-0')}>
            {i > 0 && <ChevronRight size={15} aria-hidden className="shrink-0 opacity-60" />}
            {i < steps.length - 1 || path !== here.href ? (
              <Link href={step.href} className="truncate rounded hover:text-bar-ink hover:underline">
                {step.label}
              </Link>
            ) : (
              <span aria-current="page" className="truncate font-semibold text-bar-ink">
                {step.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
