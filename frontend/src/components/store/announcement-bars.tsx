'use client';

import { X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import type { AnnouncementBar } from '@/types/design';
import { Marquee } from '@/components/sections/marquee';
import { Backdrop } from '@/components/ui/backdrop';
import { CopyButton } from '@/components/ui/copy-button';
import { useNow } from '@/components/ui/countdown';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { rememberClosedBar } from '@/lib/closed-bars';
import { DEVICE_CLASS } from '@/lib/design/devices';
import { indianTime, isDark, paint } from '@/lib/design/paint';
import type { Bar, BarPlace } from '@/lib/floating';
import { heightVar } from '@/lib/height-var';
import { Tx, useT } from '@/lib/i18n';
import { isOnPath, QUIET_PAGES } from '@/lib/show-rules';
import { useShown } from './use-shown';

/** Dark shades of the main colour, which carry white text in every look. */
const DEEP = 'var(--color-brand-800)';
const DESIGNED = { color: DEEP, from: DEEP, to: 'var(--color-brand-600)' };
const TOP = heightVar('--top-h');
const BOTTOM = heightVar('--bar-h');

/** Nothing but the page and the device decides: such a bar is in the page from the start. */
const isKnownEarly = ({ rules }: AnnouncementBar) => rules.audience === 'all' && !rules.after_seconds && !rules.after_percent && !rules.hours;

/** Announcement bars of one place that this visitor sees now. */
export function AnnouncementBars({ bars, place }: { bars: Bar[]; place: BarPlace }) {
  const path = usePathname();
  const shown = useShown(bars)?.items ?? bars.filter((bar) => isKnownEarly(bar) && isOnPath(bar.rules, path));
  return (place === 'top' || !QUIET_PAGES.test(path)) && <BarGroup bars={shown} place={place} />;
}

/** The same without its rules; also for the preview of the visual editor. */
export function BarGroup({ bars, place }: { bars: Bar[]; place: BarPlace }) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const open = bars.filter(({ id }) => !closed.has(id));
  const draw = (list: Bar[]) => list.map((bar) => <NoticeBar key={bar.id} bar={bar} onClose={() => setClosed(new Set([...closed, bar.id]))} />);
  if (place === 'end') return draw(open);
  if (place === 'bottom') {
    return open.length > 0 && <div ref={BOTTOM} className="fixed inset-x-0 bottom-[calc(var(--tabbar)+env(safe-area-inset-bottom))] z-30">{draw(open)}</div>;
  }
  const staying = open.filter(({ sticky }) => sticky);
  return (
    <>
      {staying.length > 0 && <div ref={TOP} className="sticky top-0 z-[45]">{draw(staying)}</div>}
      {draw(open.filter(({ sticky }) => !sticky))}
    </>
  );
}

function NoticeBar({ bar, onClose }: { bar: Bar; onClose: () => void }) {
  const t = useT();
  const { id, at, texts, change, seconds, cta, coupon_code, countdown_to, background, text_color, closable, rules } = bar;
  const end = countdown_to ?? rules.ends_at;
  const endTime = end ? indianTime(end).getTime() : null;
  const isOver = useOver(endTime);
  if (!texts.some(({ text }) => text) || isOver) return null;
  return (
    <div
      data-bar-id={id}
      data-edit={`floating:${id}`}
      data-field={`bars.${at}`}
      role="region"
      aria-label={t('notice.label')}
      className={cn('relative isolate px-12 py-2 text-center text-[13px] leading-5 font-semibold sm:text-sm', DEVICE_CLASS[rules.devices])}
      style={{ background: paint(background, DESIGNED), color: text_color }}
    >
      <Backdrop background={background} />
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
        {change === 'run' ? (
          <Marquee label={t('notice.label')} seconds={Math.max(12, seconds * texts.length * 2)} className="min-w-0 basis-full">
            {/* A few short texts repeat, so that they fill the line. */}
            {Array.from({ length: Math.ceil(5 / texts.length) }, (_, round) => texts.map((text, i) => <li key={`${round}-${text.id}`} aria-hidden={round > 0 || undefined}><OneText bar={bar} at={i} isExtra={round > 0} /></li>))}
          </Marquee>
        ) : (
          <TakingTurns bar={bar} />
        )}
        {countdown_to && endTime !== null && <TimeLeft end={endTime} />}
        {coupon_code && <CopyButton text={coupon_code} label={coupon_code} className="min-h-6! border border-dashed border-current/60 px-2! text-current! hover:bg-current/15!" />}
        {cta && (
          <SmartLink href={cta.url} className="rounded-full px-3.5 py-0.5 font-bold transition-opacity hover:opacity-85" style={{ background: text_color, color: isDark(text_color) ? '#ffffff' : DEEP }}>
            <Tx field={`bars.${at}.cta.label`}>{cta.label}</Tx>
          </SmartLink>
        )}
      </div>
      {closable && (
        <button
          type="button"
          onClick={() => {
            rememberClosedBar(bar);
            onClose();
          }}
          aria-label={t('common.close')}
          className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full hover:bg-current/15"
        >
          <X size={17} aria-hidden />
        </button>
      )}
    </div>
  );
}

function OneText({ bar: { at: barAt, texts, icons }, at, isExtra }: { bar: Bar; at: number; isExtra?: boolean }) {
  const { text, url } = texts[at]!;
  const classes = 'inline-flex items-center justify-center gap-2';
  const content = (
    <>
      {icons[at] && <span className="shrink-0">{icons[at]}</span>}
      <Tx field={`bars.${barAt}.texts.${at}.text`}>{text}</Tx>
    </>
  );
  return url ? (
    <SmartLink href={url} tabIndex={isExtra ? -1 : undefined} className={cn(classes, 'underline-offset-3 hover:underline')}>
      {content}
    </SmartLink>
  ) : (
    <span className={classes}>{content}</span>
  );
}

/** Several texts share one place, as wide and high as the longest. The change waits while somebody reads or uses the bar. */
function TakingTurns({ bar }: { bar: Bar }) {
  const { texts, seconds, change } = bar;
  const [turn, setTurn] = useState(0);
  const [isRead, setIsRead] = useState(false);
  useEffect(() => {
    if (texts.length < 2 || isRead) return;
    const timer = setInterval(() => !document.hidden && setTurn((now) => now + 1), seconds * 1000);
    return () => clearInterval(timer);
  }, [texts.length, seconds, isRead]);
  const shown = turn % texts.length;
  return (
    <div className="grid items-center *:[grid-area:1/1]" onPointerEnter={() => setIsRead(true)} onPointerLeave={() => setIsRead(false)} onFocus={() => setIsRead(true)} onBlur={() => setIsRead(false)}>
      {texts.map(({ id }, i) => (
        <p key={id} inert={i !== shown} className={cn('transition-[opacity,translate] duration-500 motion-reduce:transition-none', i !== shown && 'opacity-0', i !== shown && change === 'slide' && (i < shown ? '-translate-y-3' : 'translate-y-3'))}>
          <OneText bar={bar} at={i} />
        </p>
      ))}
    </div>
  );
}

/** Pages are cached for some minutes, so the browser takes the bar away when its time is over. */
function useOver(end: number | null): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (end === null) return;
    const left = end - Date.now();
    // Longer waits do not fit into a timer; nobody keeps a page open for weeks.
    if (left > 2 ** 31 - 1) return;
    const timer = setTimeout(() => setOver(true), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [end]);
  return over;
}

function TimeLeft({ end }: { end: number }) {
  const now = useNow();
  const left = now === null ? null : Math.max(0, Math.floor((end - now) / 1000));
  const two = (value: number) => String(value).padStart(2, '0');
  return (
    <span role="timer" className="rounded-md bg-current/15 px-2 tabular-nums">
      {left === null ? '--:--:--' : `${left >= 86400 ? `${Math.floor(left / 86400)}d ` : ''}${two(Math.floor((left % 86400) / 3600))}:${two(Math.floor((left % 3600) / 60))}:${two(left % 60)}`}
    </span>
  );
}
