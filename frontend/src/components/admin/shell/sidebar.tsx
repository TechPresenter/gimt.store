'use client';

import { ChevronRight, Clock, LogOut, X } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useToast } from '@/components/providers/toast';
import { clock, useSecondsLeft } from '@/lib/admin/idle';
import { navItemOf, visibleNav, type NavGroup, type NavItem } from '@/lib/admin/nav';
import { useLook } from '@/lib/admin/look/context';
import { useAdmin } from '@/lib/admin/session';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { MediaImage } from '@/components/ui/media-image';
import { placePanel, Popover } from '@/components/ui/popover';

const ROW = 'group/row flex min-h-9.5 w-full items-center gap-2.75 rounded-[10px] px-2.5 py-1.5 text-left text-[14px] font-semibold transition-colors focus-visible:outline-side-ink max-lg:min-h-11';
const ACTIVE = 'bg-linear-100 from-active to-active-to text-on-active';
/** The section of the open page, while its pages are in view. */
const OPEN = 'bg-side-on text-side-on-ink';
const QUIET = 'text-side-ink/90 hover:bg-side-ink/8 hover:text-side-ink';

interface SidebarProps {
  /** Icons only; sections open as a menu beside them. */
  collapsed?: boolean;
  /** Shows a close button, for the drawer on small screens. */
  onClose?: () => void;
  /** While that drawer is closed. */
  hidden?: boolean;
  /** Page whose entry is marked, for the preview of the designer; the open page by default. */
  path?: string;
}

export function Sidebar({ collapsed = false, onClose, hidden = false, path }: SidebarProps) {
  const { user, counts } = useAdmin();
  const { look } = useLook();
  const groups = visibleNav(user.permissions);
  const pathname = usePathname();
  const current = navItemOf(path ?? pathname)?.href;
  const activeKey = groups.find((group) => group.items.some((item) => item.href === current))?.key;
  // One section is open at a time: that of the page, or the one somebody opened since.
  const [picked, setPicked] = useState<{ on?: string; key: string | null }>();
  const openKey = picked && picked.on === activeKey ? picked.key : activeKey;
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    const entry = box?.querySelector<HTMLElement>('[aria-current=page]');
    if (!box || !entry || hidden) return;
    const [frame, own] = [box.getBoundingClientRect(), entry.getBoundingClientRect()];
    if (own.top < frame.top || own.bottom > frame.bottom - 24) box.scrollTop += own.top - frame.top - frame.height / 2;
  }, [current, collapsed, hidden]);
  // A section that was opened comes into view when it has unfolded and the other one has closed; a long one with its name at the top.
  useEffect(() => {
    const box = scroller.current;
    if (!box || !picked?.key) return;
    let isLatest = true;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    void Promise.allSettled(box.getAnimations({ subtree: true }).map(({ finished }) => finished)).then(() => {
      if (isLatest) box.querySelector(`#nav-${picked.key}`)?.parentElement?.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
    });
    return () => {
      isLatest = false;
    };
  }, [picked]);
  const countOf = (items: NavItem[]) => items.reduce((sum, item) => sum + (item.count ? counts[item.count] : 0), 0);

  return (
    <div className="flex h-full flex-col overflow-hidden border-r border-side-line text-side-ink [background:var(--side-ground)]">
      <div className={cn('flex h-16 shrink-0 items-center gap-2 border-b border-side-line', collapsed ? 'justify-center' : 'px-3.5')}>
        <Link href="/admin" aria-label="GIMT.Store admin panel" className={cn('flex min-w-0 items-center gap-2.5 rounded-xl bg-white focus-visible:outline-side-ink', collapsed ? 'size-11 justify-center' : 'h-12 max-w-full px-3.5')}>
          {look.logo ? (
            <MediaImage src={look.logo} alt="" width={440} height={104} className={cn('object-contain', collapsed ? 'size-9' : 'h-9 w-auto max-w-full')} />
          ) : (
            <Image src="/images/brand/mark.svg" alt="" width={52} height={52} unoptimized className="size-7.5 shrink-0" />
          )}
          {!collapsed && !look.logo && <span className="text-[17px] leading-none font-bold tracking-[-0.01em] text-[#17172f]">GIMT.Store</span>}
        </Link>
        {onClose && (
          <button type="button" aria-label="Close menu" onClick={onClose} className="ml-auto flex size-10 shrink-0 items-center justify-center rounded-lg hover:bg-side-ink/10 focus-visible:outline-side-ink">
            <X size={20} />
          </button>
        )}
      </div>

      <div ref={scroller} className="side-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <nav aria-label="Admin sections" className="px-2.5 py-2.5">
          <ul className="grid gap-0.5">
            {groups.map((group) => {
              const active = group.key === activeKey;
              const count = countOf(group.items);
              const only = group.items.length === 1 ? group.items[0] : undefined;
              if (collapsed) return <li key={group.key}>{only ? <IconLink group={group} item={only} active={active} count={count} /> : <IconMenu group={group} current={current} active={active} count={count} counts={counts} />}</li>;
              const open = openKey === group.key;
              const content = (
                <>
                  <group.icon size={18.5} strokeWidth={1.9} aria-hidden className="shrink-0" />
                  <span className="min-w-0 flex-1 leading-tight">{group.label}</span>
                  {count > 0 && (!!only || !open) && <Count value={count} />}
                  {!only && <ChevronRight size={16} aria-hidden className={cn('shrink-0 opacity-70 transition-transform duration-200', open && 'rotate-90')} />}
                </>
              );
              return (
                <li key={group.key}>
                  {only ? (
                    <Link href={only.href} aria-current={active ? 'page' : undefined} className={cn(ROW, active ? ACTIVE : QUIET)}>
                      {content}
                    </Link>
                  ) : (
                    <button type="button" aria-expanded={open} aria-controls={`nav-${group.key}`} onClick={() => setPicked({ on: activeKey, key: open ? null : group.key })} className={cn(ROW, active ? (open ? OPEN : ACTIVE) : open ? OPEN : QUIET)}>
                      {content}
                    </button>
                  )}
                  {!only && (
                    <div id={`nav-${group.key}`} inert={!open} className={cn('grid transition-[grid-template-rows] duration-200', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                      <ul className="ml-5 min-h-0 overflow-hidden border-l border-side-line pl-3">
                        {group.items.map((item) => (
                          <li key={item.href} className="first:pt-1 last:pb-1">
                            <SubLink item={item} active={item.href === current} count={item.count ? counts[item.count] : 0} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
      {!collapsed && look.sidebar.show_card && <SessionCard />}
    </div>
  );
}

/** How long the session lasts without activity, and the way out. */
function SessionCard() {
  const { logout } = useAdmin();
  const toast = useToast();
  const { left, total } = useSecondsLeft();
  return (
    <div className="shrink-0 p-3">
      <div className="rounded-[14px] border border-side-line bg-side-ink/7 p-3">
        {left !== null && (
          <>
            <p role="timer" aria-live="off" title="You are signed out after this time without activity" className="flex items-center gap-2 text-[13.5px] font-semibold">
              <Clock size={16} aria-hidden className="text-[#f5b921]" /> Session <span className="ml-auto tabular-nums">{clock(left)}</span>
            </p>
            <span aria-hidden className="mt-2.5 mb-3 block h-1 overflow-hidden rounded-full bg-side-ink/15">
              <span className="block h-full rounded-full bg-[#f5b921]" style={{ width: `${total ? (left / total) * 100 : 0}%` }} />
            </span>
          </>
        )}
        <button type="button" onClick={() => void logout().catch((error: unknown) => toast.error(errorMessage(error)))} className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-side-line bg-side-ink/8 text-[13.5px] font-semibold transition-colors hover:bg-side-ink/15 focus-visible:outline-side-ink max-lg:min-h-11">
          <LogOut size={16} aria-hidden /> Log out
        </button>
      </div>
    </div>
  );
}

const Count = ({ value }: { value: number }) => <span className="rounded-full bg-side-ink/14 px-1.75 text-xs leading-4.5 font-semibold tabular-nums">{value > 999 ? '999+' : value}</span>;

const SubLink = ({ item, active, count }: { item: NavItem; active: boolean; count: number }) => (
  <Link href={item.href} aria-current={active ? 'page' : undefined} className={cn('flex min-h-8.5 items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-[13.5px] leading-tight transition-colors focus-visible:-outline-offset-2 focus-visible:outline-side-ink max-lg:min-h-10', active ? `${ACTIVE} font-semibold` : 'text-side-ink/78 hover:bg-side-ink/8 hover:text-side-ink')}>
    {item.label}
    {count > 0 && <Count value={count} />}
  </Link>
);

const iconClass = (active: boolean) => cn('relative mx-auto flex h-10 w-11 items-center justify-center rounded-[10px] transition-colors focus-visible:outline-side-ink', active ? ACTIVE : QUIET);
const Dot = ({ count }: { count: number }) =>
  count > 0 ? (
    <span title={`${count} waiting`} className="absolute top-1.5 right-1.5 size-2 rounded-full bg-side-dot">
      <span className="sr-only">{count} waiting</span>
    </span>
  ) : null;

/** Name beside an icon, for mouse and keyboard. In the top layer, because the sidebar cuts off what sticks out of it. */
function Tip({ text, children }: { text: string; children: ReactNode }) {
  const tip = useRef<HTMLSpanElement>(null);
  const show = (e: { currentTarget: HTMLElement; target: EventTarget }) => {
    const anchor = e.currentTarget.querySelector<HTMLElement>('a, button');
    // Not while the menu of this entry is open, and not when the focus is inside that menu.
    if (!tip.current || !anchor?.contains(e.target as Node) || anchor.ariaExpanded === 'true') return;
    tip.current.showPopover();
    placePanel(tip.current, anchor, 'right');
  };
  const hide = () => tip.current?.hidePopover();
  return (
    <span className="block" onMouseOver={show} onMouseLeave={hide} onFocus={show} onBlur={hide} onClick={hide}>
      {children}
      <span ref={tip} popover="manual" aria-hidden className="pointer-events-none fixed m-0 rounded-lg border-0 bg-ink-900 px-2.5 py-1.5 text-[13px] font-medium text-surface shadow-pop">
        {text}
      </span>
    </span>
  );
}

const IconLink = ({ group, item, active, count }: { group: NavGroup; item: NavItem; active: boolean; count: number }) => (
  <Tip text={group.label}>
    <Link href={item.href} aria-label={group.label} aria-current={active ? 'page' : undefined} className={iconClass(active)}>
      <group.icon size={19.5} strokeWidth={1.9} aria-hidden />
      <Dot count={count} />
    </Link>
  </Tip>
);

function IconMenu({ group, current, active, count, counts }: { group: NavGroup; current?: string; active: boolean; count: number; counts: Record<string, number> }) {
  return (
    <Tip text={group.label}>
      <Popover
        label={group.label}
        iconOnly
        tip={false}
        placement="right"
        triggerClass={iconClass(active)}
        panelClass="min-w-56 border-side-line! bg-side! text-side-ink!"
        trigger={
          <>
            <group.icon size={19.5} strokeWidth={1.9} aria-hidden />
            <Dot count={count} />
          </>
        }
      >
        {(close) => (
          <div className="p-2" onClick={(e) => (e.target as Element).closest('a') && close()}>
            <p className="px-2.5 pt-1 pb-1.5 text-sm font-bold">{group.label}</p>
            <ul>
              {group.items.map((item) => (
                <li key={item.href}>
                  <SubLink item={item} active={item.href === current} count={item.count ? (counts[item.count] ?? 0) : 0} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </Popover>
    </Tip>
  );
}
