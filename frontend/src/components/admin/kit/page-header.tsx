'use client';

import { ChevronLeft, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { navItemOf } from '@/lib/admin/nav';
import { cn } from '@/lib/cn';
import { SectionTabs } from '../shell/section-tabs';

interface PageHeaderProps {
  title: ReactNode;
  /** Facts about what is shown, e.g. the SKU or the date of an order. Not an explanation of the page. */
  description?: ReactNode;
  /** Pages above this one; the last one with an address becomes the way back. */
  crumbs?: { label: string; href?: string }[];
  /** Beside the title, e.g. a StatusPill. */
  badge?: ReactNode;
  /** Buttons on the right. */
  actions?: ReactNode;
  /** Another icon than the one of the page in the menu. */
  icon?: LucideIcon;
  className?: string;
}

/** Top of every admin page, with the tabs of its section below; holds the only h1. */
export function PageHeader({ title, description, crumbs, badge, actions, icon, className }: PageHeaderProps) {
  const Icon = icon ?? navItemOf(usePathname())?.icon;
  const back = crumbs?.findLast((crumb) => crumb.href);
  return (
    <>
      <header className={cn('mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3.5', className)}>
        <div className="flex min-w-0 items-center gap-3.5 md:flex-1 md:basis-72">
          {Icon && (
            <span aria-hidden className="flex size-11.5 shrink-0 items-center justify-center rounded-[14px] bg-linear-135 from-active to-active-to text-on-active max-sm:hidden">
              <Icon size={22} strokeWidth={1.9} />
            </span>
          )}
          <div className="min-w-0">
            {back?.href && (
              <Link href={back.href} className="-ml-1 inline-flex min-h-6 items-center gap-0.5 rounded text-[13px] font-medium text-ink-500 hover:text-brand-700">
                <ChevronLeft size={16} aria-hidden /> {back.label}
              </Link>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-[22px] leading-tight font-bold tracking-[-0.015em] break-words text-ink-950 lg:text-[25px]">{title}</h1>
              {badge}
            </div>
            {description && <p className="mt-0.5 max-w-3xl text-sm leading-snug text-ink-600">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </header>
      <SectionTabs />
    </>
  );
}
