'use client';

import { X } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { Device, FloatCorner, FloatingItem } from '@/types/design';
import { useCart } from '@/components/providers/cart';
import { useFeatureHere } from '@/components/providers/features';
import { CountBadge } from '@/components/ui/badge';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { inkOn } from '@/lib/design/color';
import { fillTokens } from '@/lib/design/text';
import { tone } from '@/lib/design/tones';
import type { Float } from '@/lib/floating';
import { Tx, useT } from '@/lib/i18n';

const SCROLLED_PX = 900;
const SIZES = {
  small: { box: 'h-11 min-w-11', disc: 'size-[34px]', text: 'text-[13px]', pad: 'sm:px-4', end: 'pr-3' },
  medium: { box: 'h-13 min-w-13', disc: 'size-[42px]', text: 'text-[15px]', pad: 'sm:px-5', end: 'pr-4' },
  large: { box: 'h-15 min-w-15', disc: 'size-[50px]', text: 'text-base', pad: 'sm:px-6', end: 'pr-5' },
};
const ALIGN = { left: 'items-start', right: 'items-end', center: 'items-center' };
/** Where the small buttons of a group open, seen from the group. */
const OPENS = { top: 'top-full pt-2.5', middle: 'top-1/2 -translate-y-1/2', bottom: 'bottom-full pb-2.5' };

type Side = keyof typeof ALIGN;
type Edge = keyof typeof OPENS;
const partsOf = (corner: FloatCorner) => corner.split('-') as [Edge, Side];

/** Buttons in the same corner stand on top of each other; the first one says how far from the edge. */
function stackStyle({ corner, x, y }: FloatingItem['place'][Device]): CSSProperties {
  const [edge, side] = partsOf(corner);
  return {
    ...(edge === 'top' ? { top: `calc(var(--head) + ${y}px)` } : edge === 'middle' ? { top: `calc(50% + ${y}px)`, translate: '0 -50%' } : { bottom: `calc(var(--dock) + ${y}px)` }),
    ...(side === 'center' ? { left: `calc(50% + ${x}px)`, translate: '-50% 0' } : { [side]: x }),
  };
}

/** The buttons that float over the page. Which of them are shown is decided by the caller; `isStill`: for the preview, "back to top" waits for nothing. */
export function FloatingButtons({ floats, device, isStill = false }: { floats: Float[]; device: Device; isStill?: boolean }) {
  const stacks = new Map<FloatCorner, Float[]>();
  for (const float of floats) {
    const { corner } = float.place[device];
    stacks.set(corner, [...(stacks.get(corner) ?? []), float]);
  }
  return [...stacks].map(([corner, items]) => (
    <div key={corner} className={cn('floating pointer-events-none fixed z-30 flex flex-col gap-2.5 *:pointer-events-auto', ALIGN[partsOf(corner)[1]])} style={stackStyle(items[0]!.place[device])}>
      {items.map((item) => (
        <FloatingButton key={item.id} item={item} corner={corner} isStill={isStill} />
      ))}
    </div>
  ));
}

function FloatingButton({ item, corner, isStill }: { item: Float; corner: FloatCorner; isStill: boolean }) {
  const { id, at, kind, url } = item;
  const t = useT();
  const cart = useCart();
  const opensCart = useFeatureHere('mini_cart');
  const [edge, side] = partsOf(corner);
  const name = t.text(item.label);
  const shared = { 'data-edit': `floating:${id}`, 'data-field': `items.${at}`, 'aria-label': name, className: lookOf(item), style: coloursOf(item) };
  const face = <Face item={item} side={side} />;

  if (kind === 'group') return <Group item={item} edge={edge} side={side} shared={shared} />;
  if (kind === 'social') return <Social item={item} side={side} />;
  if (kind === 'back_to_top') return <BackToTop shared={shared} isStill={isStill}>{face}</BackToTop>;
  if (kind === 'cart') {
    return (
      <SmartLink
        {...shared}
        href={url!}
        data-progress="off"
        aria-label={`${name} (${cart.count})`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || !opensCart) return;
          e.preventDefault();
          cart.setDrawerOpen(true);
        }}
      >
        {face}
        <CountBadge count={cart.count} className="absolute -top-1 -right-1" />
      </SmartLink>
    );
  }
  const isChat = kind === 'whatsapp' && !!item.message && /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(url!);
  /** The message may name the page, which is only known at the moment of the click. */
  const chatUrl = () => {
    const chat = new URL(url!);
    chat.searchParams.set('text', fillTokens(t.text(item.message!), { page_title: document.title, page_url: location.origin + location.pathname }));
    return chat.href;
  };
  const refresh = isChat ? (e: { currentTarget: HTMLAnchorElement }) => void (e.currentTarget.href = chatUrl()) : undefined;
  return (
    <SmartLink {...shared} href={isChat ? chatUrl() : url!} onPointerDown={refresh} onClick={refresh}>
      {face}
    </SmartLink>
  );
}

function lookOf({ kind, background, size, shape, show_label, effect }: Float): string {
  const isPlain = !background && (kind === 'whatsapp' || kind === 'back_to_top');
  const hasDisc = !background && kind === 'whatsapp';
  const { box, text } = SIZES[size];
  return cn(
    'float group/float relative flex animate-fade-up items-center justify-center font-semibold whitespace-nowrap shadow-pop transition duration-200',
    box,
    text,
    shape === 'rounded' ? 'rounded-2xl' : 'rounded-full',
    hasDisc && 'p-1',
    show_label === 'always' && shape !== 'round' && (hasDisc ? 'sm:pr-5' : SIZES[size].pad),
    isPlain ? 'border border-line bg-surface' : background ? 'bg-(--float) text-(--float-ink) hover:brightness-110' : 'bg-btn text-(--float-ink,var(--color-btn-ink)) btn-ring hover:brightness-110',
    hasDisc && 'text-ink-950 hover:scale-[1.03]',
    isPlain && kind === 'back_to_top' && 'text-brand-700 hover:bg-brand-600 hover:text-on-brand',
    effect !== 'none' && `float-${effect}`,
  );
}

const coloursOf = ({ background, color }: Pick<Float, 'background' | 'color'>) =>
  ({ '--float': background ? tone(background) : undefined, '--float-ink': color ? tone(color) : background ? inkOn(background) : undefined }) as CSSProperties;

/** Icon and name. Round buttons have their name beside them, the others inside. */
function Face({ item: { at, kind, icon, label, show_label, size, shape, background }, side }: { item: Float; side: Side }) {
  const hasDisc = !background && kind === 'whatsapp';
  const words = <Tx field={`items.${at}.label`}>{label}</Tx>;
  return (
    <>
      <span className={cn('flex shrink-0 items-center justify-center', hasDisc && `rounded-full bg-[#25d366] text-white ${SIZES[size].disc}`)}>{icon}</span>
      {show_label === 'never' ? null : shape === 'round' ? (
        <span
          className={cn(
            'pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-lg border border-line bg-surface px-3 py-1.5 text-[13px] text-ink-900 shadow-pop transition-opacity max-sm:hidden',
            side === 'left' ? 'left-full ml-2.5' : 'right-full mr-2.5',
            show_label === 'hover' && 'opacity-0 group-hover/float:opacity-100 group-focus-visible/float:opacity-100',
          )}
        >
          {words}
        </span>
      ) : show_label === 'always' ? (
        <span className="ml-2.5 max-sm:hidden">{words}</span>
      ) : (
        <span className="grid grid-cols-[0fr] transition-[grid-template-columns] duration-200 group-hover/float:grid-cols-[1fr] group-focus-visible/float:grid-cols-[1fr] max-sm:hidden">
          <span className="overflow-hidden">
            <span className={cn('block pl-2.5', SIZES[size].end)}>{words}</span>
          </span>
        </span>
      )}
    </>
  );
}

interface Shared {
  className: string;
  style: CSSProperties;
  'aria-label': string;
}

function BackToTop({ shared, isStill, children }: { shared: Shared; isStill: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(isStill);
  useEffect(() => {
    if (isStill) return;
    const onScroll = () => setShown(window.scrollY > SCROLLED_PX);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isStill]);
  return (
    <button
      type="button"
      {...shared}
      title={shared['aria-label']}
      inert={!shown}
      onClick={() => {
        const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: isCalm ? 'auto' : 'smooth' });
        document.getElementById('main')?.focus({ preventScroll: true });
      }}
      className={cn(shared.className, 'transition-[opacity,translate,background-color,color]', !shown && 'translate-y-2 opacity-0')}
    >
      {children}
    </button>
  );
}

/** One button that opens several, for example all ways to reach the shop. */
function Group({ item, edge, side, shared }: { item: Float; edge: Edge; side: Side; shared: Shared }) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);
  const list = `float-${item.id}`;
  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        setOpen(false);
        root.current?.querySelector('button')?.focus();
      }}
    >
      <button type="button" {...shared} aria-expanded={open} aria-controls={list} onClick={() => setOpen(!open)}>
        {open ? <X size={24} aria-hidden /> : <Face item={item} side={side} />}
      </button>
      <ul
        id={list}
        hidden={!open}
        className={cn('absolute z-10 flex w-max flex-col gap-2 not-[[hidden]]:animate-fade-up [[hidden]]:hidden', OPENS[edge], edge === 'middle' ? (side === 'left' ? 'left-full pl-2.5' : 'right-full pr-2.5') : side === 'left' ? 'left-0' : side === 'right' ? 'right-0' : 'left-1/2 -translate-x-1/2', ALIGN[side])}
      >
        {item.links.map((link) => (
          <li key={link.id}>
            <SmartLink href={link.url} onClick={() => setOpen(false)} className={cn('flex items-center gap-2.5 text-[13px] font-semibold text-ink-900', side === 'left' && 'flex-row-reverse')}>
              <span className="rounded-lg border border-line bg-surface px-3 py-1.5 shadow-card">
                <Tx field={`items.${item.at}.items.${link.at}.label`}>{link.label}</Tx>
              </span>
              <span className="flex size-11 items-center justify-center rounded-full bg-(--float,var(--color-surface)) text-(--float-ink,var(--color-brand-700)) shadow-pop transition-transform hover:scale-105" style={coloursOf({ background: link.color, color: null })}>
                {link.icon}
              </span>
            </SmartLink>
          </li>
        ))}
      </ul>
    </div>
  );
}

const ICON_BOX = { small: 'size-8', medium: 'size-10', large: 'size-12' };

/** All social networks of the settings in one strip: along the edge, or in a line at the bottom. */
function Social({ item: { id, at, label, links, size, shape, background, color, effect }, side }: { item: Float; side: Side }) {
  const t = useT();
  return (
    <ul
      data-edit={`floating:${id}`}
      data-field={`items.${at}`}
      aria-label={t.text(label)}
      style={coloursOf({ background, color })}
      className={cn('float flex animate-fade-up gap-1.5 border border-line bg-(--float,var(--color-surface)) p-1.5 shadow-pop', side !== 'center' && 'flex-col', shape === 'rounded' ? 'rounded-2xl' : 'rounded-full', effect !== 'none' && `float-${effect}`)}
    >
      {links.map((link) => (
        <li key={link.id}>
          <a
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={link.label}
            title={link.label}
            className={cn('flex items-center justify-center transition-transform hover:scale-110', ICON_BOX[size], shape === 'rounded' ? 'rounded-xl' : 'rounded-full', color ? 'text-(--float-ink)' : `text-white ${link.className}`)}
          >
            {link.icon}
          </a>
        </li>
      ))}
    </ul>
  );
}
