'use client';

import { ChevronDown, Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { HeaderDesign } from '@/types/design';
import { Backdrop } from '@/components/ui/backdrop';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { barStyle } from '@/lib/design/paint';
import { useT } from '@/lib/i18n';
import type { MenuData, NavItem } from '@/lib/menu';
import { routes } from '@/lib/urls';
import { MegaMenu } from './mega-menu';

const OPEN_DELAY = 110;
const CLOSE_DELAY = 220;

/** Key of the "All Categories" panel; menu entries use their id. */
const ALL = '*';
const ALL_BUTTON = 'flex h-[38px] shrink-0 items-center gap-2 rounded-lg bg-btn px-3 text-[13px] font-semibold whitespace-nowrap text-btn-ink btn-ring transition hover:bg-btn-hover @min-[1300px]:gap-2.5 @min-[1300px]:px-4 @min-[1440px]:min-w-[180px] @min-[1440px]:justify-center';
const PLAIN = 'h-10 hover:text-(--bar-hover,var(--color-brand-700))';
const MARKED = 'h-[30px] bg-rose-soft px-2.5 text-rose hover:bg-rose-line @min-[1300px]:px-3.5 @min-[1440px]:px-[15px]';
const DESIGNED = { color: 'var(--color-surface)', from: 'var(--color-surface)', to: 'var(--color-brand-50)' };

/** Moves focus between the links of a panel with the arrow keys. */
function moveFocus(e: KeyboardEvent<HTMLElement>, panel: HTMLElement | null) {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step || !panel) return;
  e.preventDefault();
  const links = [...panel.querySelectorAll<HTMLElement>('a[href]')];
  const at = links.indexOf(document.activeElement as HTMLElement);
  links.at(at < 0 ? 0 : (at + step) % links.length)?.focus();
}

/** Menu row. One panel is open at a time: by hover, click or keyboard; Escape closes it. */
export function NavBar({ menu, design, centred }: { menu: MenuData; design: HeaderDesign['menu']; centred: boolean }) {
  const t = useT();
  const pathname = usePathname();
  const root = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [open, setOpen] = useState<string | null>(null);
  const [openedOn, setOpenedOn] = useState(pathname);

  // Following a link closes the menu.
  if (openedOn !== pathname) {
    setOpenedOn(pathname);
    setOpen(null);
  }

  const hover = useCallback((key: string | null) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(key), key ? OPEN_DELAY : CLOSE_DELAY);
  }, []);
  const toggle = (key: string) => {
    clearTimeout(timer.current);
    setOpen((current) => (current === key ? null : key));
  };
  const close = useCallback(() => {
    clearTimeout(timer.current);
    setOpen(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && close();
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, close]);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** Mouse only: a tap also sends pointerenter and would fight with the click. */
  const hoverProps = (key: string) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'mouse' && hover(key),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType === 'mouse' && hover(null),
  });

  return (
    <nav
      ref={root}
      aria-label={t('nav.categories')}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        root.current?.querySelector<HTMLElement>(`[data-toggle="${open}"]`)?.focus();
        close();
      }}
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && close()}
      className="relative isolate hidden border-y border-line shadow-[0_3px_6px_color-mix(in_srgb,var(--color-brand-900)_4%,transparent)] lg:block"
      style={barStyle(design.background, design.text, DESIGNED, true)}
    >
      <Backdrop background={design.background} />
      <div className={cn('@container container-shell flex h-[41px] items-center gap-1', centred ? 'justify-evenly' : 'justify-between')}>
        {menu.showAll && !menu.hasPanel && (
          <Link href={routes.categories} data-btn className={ALL_BUTTON}>
            <Menu size={20} aria-hidden />
            {t('nav.allCategories')}
          </Link>
        )}
        {menu.showAll && menu.hasPanel && (
          <div className="h-[38px] shrink-0" {...hoverProps(ALL)}>
            <button
              type="button"
              data-toggle={ALL}
              data-btn
              aria-expanded={open === ALL}
              aria-controls="mega-menu"
              onClick={() => toggle(ALL)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowDown') return;
                e.preventDefault();
                setOpen(ALL);
                requestAnimationFrame(() => document.querySelector<HTMLElement>('#mega-menu [data-category]')?.focus());
              }}
              className={ALL_BUTTON}
            >
              <Menu size={20} aria-hidden />
              {t('nav.allCategories')}
              <ChevronDown size={15} aria-hidden className={cn('transition-transform duration-200', open === ALL && 'rotate-180')} />
            </button>
          </div>
        )}

        {menu.items.map((item) => {
          const { id, at, label, url, icon, badge, highlight, links, isExams, fitClass } = item;
          const field = `menu.items.${at}.label`;
          const active = pathname === url || pathname.startsWith(`${url}/`);
          const opens = links.length > 0;
          return (
            <div key={id} {...(opens && hoverProps(id))} className={cn('relative flex h-10 items-center', highlight ? 'shrink-0 @min-[1440px]:-mr-2.5' : fitClass)}>
              <div className={cn('flex items-center rounded-lg transition-colors', highlight ? MARKED : PLAIN, !highlight && (active || open === id) && 'text-(--bar-hover,var(--color-brand-700))')}>
                <SmartLink
                  href={url}
                  aria-current={active ? 'page' : undefined}
                  className={cn('flex h-full items-center whitespace-nowrap', highlight ? 'gap-2 text-[13px] font-bold [&>svg]:fill-current [&>svg]:[fill-opacity:0.2]' : cn('gap-1.5 pl-1 text-[12px] font-semibold @min-[1300px]:text-[12.5px]', !opens && 'pr-1'))}
                >
                  {icon}
                  <span data-field={field}>{t.text(label)}</span>
                  <ItemBadge text={badge} />
                </SmartLink>
                {opens && (
                  <button
                    type="button"
                    data-toggle={id}
                    aria-label={t('nav.submenu', { name: t.text(label) })}
                    aria-expanded={open === id}
                    onClick={() => toggle(id)}
                    onKeyDown={(e) => {
                      if (e.key !== 'ArrowDown') return;
                      e.preventDefault();
                      setOpen(id);
                      requestAnimationFrame(() => document.querySelector<HTMLElement>(`#nav-${id} a`)?.focus());
                    }}
                    className="flex h-8 w-4 items-center justify-center rounded @min-[1300px]:w-[19px]"
                  >
                    <ChevronDown size={14} strokeWidth={2.4} aria-hidden className={cn('transition-transform duration-200', open === id && 'rotate-180')} />
                  </button>
                )}
              </div>
              {opens && open === id && <NavPanel item={item} allLabel={isExams ? t('nav.allExams') : t('nav.viewAllIn', { name: t.text(label) })} onNavigate={close} />}
            </div>
          );
        })}

        {menu.button && (
          <SmartLink
            href={menu.button.url}
            className="flex h-[30px] shrink-0 items-center gap-2 rounded-lg bg-(--p-eae5fb,#eae5fb) px-2.5 text-xs font-semibold whitespace-nowrap text-brand-800 transition-colors hover:bg-brand-100 @min-[1300px]:@max-[1440px]:px-3"
          >
            {menu.button.icon}
            <span data-field="menu.button.label">{t.text(menu.button.label)}</span>
          </SmartLink>
        )}
      </div>

      {/* Always in the HTML, so search engines and people without JavaScript reach every category. */}
      {menu.showAll && menu.hasPanel && (
        <div {...hoverProps(ALL)}>
          <MegaMenu menu={menu} open={open === ALL} onNavigate={close} />
        </div>
      )}
    </nav>
  );
}

const ItemBadge = ({ text }: { text: string | null }) => {
  const t = useT();
  return text && <span className="rounded-full bg-badge px-1.5 text-[10px] leading-4 font-bold text-white">{t.text(text)}</span>;
};

interface NavPanelProps {
  item: NavItem;
  allLabel: string;
  onNavigate: () => void;
}

function NavPanel({ item: { id, links, url, isExams }, allLabel, onNavigate }: NavPanelProps) {
  const t = useT();
  const panel = useRef<HTMLDivElement>(null);
  const linkClass = 'flex min-h-9 items-center rounded-lg px-3 text-[13px] font-medium text-ink-900 hover:bg-brand-50 hover:text-brand-700';
  return (
    <div
      ref={panel}
      id={`nav-${id}`}
      onKeyDown={(e) => moveFocus(e, panel.current)}
      className={cn('absolute top-full left-1/2 z-50 -translate-x-1/2 pt-1.5', isExams ? 'w-[380px]' : 'w-[270px]')}
    >
      <div className="animate-fade-up rounded-xl border border-line bg-surface p-2 shadow-pop">
        <ul className={cn(isExams && 'grid grid-cols-2')}>
          {links.map((link) => (
            <li key={link.slug}>
              <Link href={link.url} onClick={onNavigate} className={linkClass}>
                {t.nameOf(link.slug, link.name)}
              </Link>
            </li>
          ))}
        </ul>
        <SmartLink href={url} onClick={onNavigate} className="mt-1 flex min-h-9 items-center rounded-lg border-t border-line px-3 text-[13px] font-semibold text-brand-700 hover:bg-brand-50">
          {allLabel}
        </SmartLink>
      </div>
    </div>
  );
}
