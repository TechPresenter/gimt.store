'use client';

import { ArrowRight, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type KeyboardEvent } from 'react';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import type { MenuData, MenuLink } from '@/lib/menu';
import { routes } from '@/lib/urls';

interface MegaMenuProps {
  menu: MenuData;
  open: boolean;
  onNavigate: () => void;
}

/** All Categories panel: 8 categories on the left, the chosen one with its children, collections and exams on the right. */
export function MegaMenu({ menu, open, onNavigate }: MegaMenuProps) {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(menu.categories[0]?.slug);

  function onKeyDown(e: KeyboardEvent) {
    const target = document.activeElement as HTMLElement | null;
    const inList = target?.hasAttribute('data-category');
    const list = [...(root.current?.querySelectorAll<HTMLElement>(inList ? '[data-category]' : '[data-panel-links]:not([hidden]) a, [data-side] a') ?? [])];
    const at = target ? list.indexOf(target) : -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      list.at((at + (e.key === 'ArrowDown' ? 1 : -1)) % list.length)?.focus();
    } else if (e.key === 'ArrowRight' && inList) {
      e.preventDefault();
      root.current?.querySelector<HTMLElement>('[data-panel-links]:not([hidden]) a')?.focus();
    } else if (e.key === 'ArrowLeft' && !inList) {
      e.preventDefault();
      root.current?.querySelector<HTMLElement>(`[data-category="${current}"]`)?.focus();
    }
  }

  const link = (item: MenuLink, className: string) => (
    <Link href={item.url} prefetch={false} onClick={onNavigate} className={className}>
      {t.nameOf(item.slug, item.name)}
    </Link>
  );
  const plain = 'flex min-h-9 items-center rounded-lg px-3 py-1.5 text-[13px] leading-[1.15rem] font-medium text-ink-900 hover:bg-brand-50 hover:text-brand-700';
  const heading = 'px-3 pb-1.5 text-xs font-bold tracking-wide text-ink-500';

  return (
    <div id="mega-menu" ref={root} hidden={!open} onKeyDown={onKeyDown} className="absolute inset-x-0 top-full z-50">
      <div className="container-shell pt-1.5">
        <div className="flex max-w-[1180px] animate-fade-up overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
          <ul aria-label={t('nav.shopBy')} className="w-[272px] shrink-0 bg-soft p-2.5">
            {menu.categories.map((category) => (
              <li key={category.slug}>
                <Link
                  href={category.url}
                  prefetch={false}
                  data-category={category.slug}
                  onClick={onNavigate}
                  onMouseEnter={() => setCurrent(category.slug)}
                  onFocus={() => setCurrent(category.slug)}
                  className={cn(
                    'flex min-h-11 items-center gap-3 rounded-lg px-3 text-[13px] font-semibold',
                    current === category.slug ? 'bg-surface text-brand-700 shadow-card' : 'text-ink-900',
                  )}
                >
                  <span className="shrink-0 text-brand-600 [&>svg]:size-[19px]">{category.icon}</span>
                  <span className="flex-1">{t.nameOf(category.slug, category.name)}</span>
                  <ChevronRight size={15} aria-hidden className="text-ink-500" />
                </Link>
              </li>
            ))}
          </ul>

          <div className="min-w-0 flex-1 p-5">
            {menu.categories.map((category) => (
              <section key={category.slug} data-panel-links hidden={current !== category.slug} aria-label={t.nameOf(category.slug, category.name)}>
                <div className="flex items-center gap-4 px-3">
                  {category.image && open && <MediaImage src={category.image} alt="" width={72} height={56} className="h-14 w-[72px] object-contain" />}
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg leading-snug">{t.nameOf(category.slug, category.name)}</h2>
                    {category.tagline && <p className="text-[13px] text-ink-500">{category.tagline}</p>}
                  </div>
                </div>
                <ul className="mt-3 grid grid-cols-2 gap-x-2">
                  {category.children.map((child) => (
                    <li key={child.slug}>{link(child, plain)}</li>
                  ))}
                  <li>
                    <Link
                      href={category.url}
                      prefetch={false}
                      onClick={onNavigate}
                      className="flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold text-brand-700 hover:bg-brand-50"
                    >
                      {t('common.viewAll')}
                      <ArrowRight size={15} aria-hidden />
                    </Link>
                  </li>
                </ul>
              </section>
            ))}
          </div>

          {(menu.exams.length > 0 || menu.collections.length > 0) && (
            <div data-side className="flex w-[300px] shrink-0 flex-col gap-4 border-l border-line p-5">
              {menu.exams.length > 0 && (
                <section>
                  <h3 className={heading}>{t('nav.popularExams')}</h3>
                  <ul className="flex flex-wrap gap-1.5 px-3">
                    {menu.exams.map((exam) => (
                      <li key={exam.slug}>
                        {link(exam, 'inline-flex min-h-7 items-center rounded-full border border-line px-2.5 text-xs font-medium text-ink-900 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700')}
                      </li>
                    ))}
                    <li>
                      <Link href={routes.exams} prefetch={false} onClick={onNavigate} className="inline-flex min-h-7 items-center px-1.5 text-xs font-semibold text-brand-700 hover:underline">
                        {t('nav.allExams')}
                      </Link>
                    </li>
                  </ul>
                </section>
              )}
              {menu.collections.length > 0 && (
                <section>
                  <h3 className={heading}>{t('nav.collections')}</h3>
                  <ul className="grid grid-cols-1">
                    {menu.collections.slice(0, 7).map((collection) => (
                      <li key={collection.slug}>{link(collection, 'flex min-h-8 items-center rounded-lg px-3 text-[13px] font-medium text-ink-900 hover:bg-brand-50 hover:text-brand-700')}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
