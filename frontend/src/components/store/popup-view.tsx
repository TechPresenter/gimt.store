'use client';

import { Check, Copy, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import type { Popup } from '@/types/design';
import { Backdrop } from '@/components/ui/backdrop';
import { useNow } from '@/components/ui/countdown';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { Spinner } from '@/components/ui/spinner';
import { track } from '@/lib/analytics';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { inkOn } from '@/lib/design/color';
import { indianTime, isDark, paint, SOFT } from '@/lib/design/paint';
import { tone } from '@/lib/design/tones';
import { Tx, useT } from '@/lib/i18n';
import { useSubmit } from '@/lib/use-api';
import { isEmail } from '@/lib/validation';

const EXIT_MS = 250;
const SOURCE_MAX = 40;

interface PopupViewProps {
  popup: Popup;
  /** Draws it open and in the page, without taking the focus: for the preview of the visual editor. */
  inPlace?: boolean;
  onAction?: () => void;
  onSubmitted?: () => void;
  /** `isAnswered`: the visitor followed the button or signed up. */
  onClose?: (isAnswered: boolean) => void;
}

/** Where a popup stands on the screen, apart from its content. */
const PLACES = {
  modal: 'items-end justify-center sm:items-center sm:p-4',
  fullscreen: 'items-stretch',
  'slide-in': 'bottom-[calc(var(--dock)+0.75rem)] w-[calc(100vw-1.5rem)] max-w-[380px] lg:bottom-[calc(var(--dock)+1.5rem)]',
  bar: 'inset-x-0',
} as const;

/** The colours of a popup on a picture stay as chosen; those of the others follow the theme. */
const isOnPicture = ({ background, image, image_side, layout }: Popup) => background.type === 'image' || (image_side === 'background' && !!image && layout !== 'bar');
const wordsOf = (popup: Popup) => ({ '--pop-ink': isOnPicture(popup) ? popup.text_color : tone(popup.text_color), '--pop-accent': popup.accent, '--pop-on-accent': inkOn(popup.accent) }) as CSSProperties;

export function PopupView({ popup, inPlace, onAction, onSubmitted, onClose }: PopupViewProps) {
  const { layout, position, entrance } = popup;
  const id = useId();
  const isModal = layout === 'modal' || layout === 'fullscreen';
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(!!inPlace);
  const answered = useRef(false);

  useEffect(() => {
    if (inPlace) return;
    // One frame in the starting position, so that the entrance can be seen.
    const frame = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(frame);
  }, [inPlace]);

  useEffect(() => {
    if (inPlace || !isModal || !open) return;
    const element = dialog.current;
    element?.showModal();
    element?.querySelector<HTMLElement>('[data-panel]')?.focus({ preventScroll: true });
  }, [inPlace, isModal, open]);

  function close() {
    setOpen(false);
    if (isModal) dialog.current?.close();
    setTimeout(() => onClose?.(answered.current), EXIT_MS);
  }
  useEffect(() => {
    if (inPlace || isModal || !open) return;
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && !document.querySelector('dialog[open]') && close();
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const content = (
    <Card
      popup={popup}
      titleId={id}
      panel={panel}
      onClose={close}
      onAction={() => {
        answered.current = true;
        onAction?.();
        close();
      }}
      onSubmitted={() => {
        answered.current = true;
        onSubmitted?.();
      }}
    />
  );
  const shared = { 'data-edit': `popup:${popup.id}`, 'aria-labelledby': id, style: wordsOf(popup) };
  if (isModal && inPlace) {
    return (
      <div {...shared} role="dialog" data-enter={entrance} className={cn('fixed inset-0 z-50 flex bg-[rgb(16_17_46/0.5)] text-(--pop-ink)', PLACES[layout])}>
        {content}
      </div>
    );
  }
  if (isModal) {
    return (
      <dialog
        ref={dialog}
        {...shared}
        data-enter={entrance}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onMouseDown={(event) => event.target === event.currentTarget && close()}
        className={cn('overlay open:flex text-(--pop-ink)', PLACES[layout])}
      >
        {content}
      </dialog>
    );
  }
  const side = position === 'bottom-left' ? 'left-3 lg:left-6' : 'right-3 lg:right-6';
  const edge = position === 'bottom' ? 'bottom-(--dock)' : 'top-0';
  return (
    <aside {...shared} role="dialog" data-enter={entrance} data-open={open || undefined} data-bar={layout === 'bar' && position === 'bottom' ? '' : undefined} className={cn('popup fixed z-50 text-(--pop-ink)', PLACES[layout], layout === 'bar' ? edge : side)}>
      {content}
    </aside>
  );
}

interface CardProps {
  popup: Popup;
  titleId: string;
  panel: React.Ref<HTMLDivElement>;
  onClose: () => void;
  onAction: () => void;
  onSubmitted: () => void;
}

function Card({ popup, titleId, panel, onClose, onAction, onSubmitted }: CardProps) {
  const t = useT();
  const [done, setDone] = useState(false);
  const { layout, image, image_side, background, eyebrow, title, text, coupon_code, form, success_text, cta, countdown_to, text_color } = popup;
  const isBar = layout === 'bar';
  const isFull = layout === 'fullscreen';
  const isBehind = image_side === 'background' && !!image && !isBar;
  const beside = !!image && !isBar && !isBehind && image_side !== 'top' && layout !== 'slide-in';
  const above = !!image && !isBar && !isBehind && !beside;
  /** Keeps the line at the top clear of the close button. */
  const firstLine = !above && !isBar && !isFull && (layout === 'slide-in' ? 'pr-7' : beside ? 'max-sm:pr-5' : 'max-sm:px-5');
  const showsCoupon = coupon_code && (form === 'none' || done);
  const words = (
    <>
      {eyebrow && !isBar && (
        <p className={cn('mb-1.5 text-[13px] font-bold tracking-wide opacity-85', firstLine)}>
          <Tx field="eyebrow">{eyebrow}</Tx>
        </p>
      )}
      <h2 id={titleId} className={cn('leading-tight text-inherit', isBar ? 'text-sm sm:text-[15px]' : isFull ? 'text-3xl font-extrabold sm:text-5xl' : layout === 'slide-in' ? 'text-xl font-extrabold' : 'text-[26px] font-extrabold sm:text-[32px]', !eyebrow && firstLine)}>
        <Tx field="title">{title}</Tx>
      </h2>
      {text && !isBar && (
        <p className={cn('mt-2.5 leading-relaxed whitespace-pre-line opacity-90', isFull ? 'text-base sm:text-lg' : 'text-[15px]')}>
          <Tx field="text">{text}</Tx>
        </p>
      )}
      {countdown_to && <TimeLeft end={indianTime(countdown_to).getTime()} compact={isBar} />}
      {form !== 'none' &&
        (done ? (
          <p role="status" className="mt-4 flex items-start gap-2 text-base font-semibold">
            <Check size={20} aria-hidden className="mt-0.5 shrink-0" />
            <Tx field="success_text">{success_text}</Tx>
          </p>
        ) : (
          <SignUp popup={popup} compact={isBar} onDone={() => { setDone(true); onSubmitted(); }} />
        ))}
      {showsCoupon && <Coupon code={coupon_code} compact={isBar} />}
      {cta && (form === 'none' || done) && (
        <SmartLink href={cta.url} data-btn onClick={onAction} className={cn('inline-flex items-center justify-center rounded-btn bg-(--pop-accent) font-bold text-(--pop-on-accent) transition hover:brightness-110', isBar ? 'min-h-8 px-4 text-[13px]' : 'mt-5 min-h-12 px-7 text-base')}>
          <Tx field="cta.label">{cta.label}</Tx>
        </SmartLink>
      )}
    </>
  );
  return (
    <div
      ref={panel}
      data-panel
      tabIndex={-1}
      className={cn(
        'relative isolate overflow-hidden shadow-pop outline-none',
        isBar && 'w-full px-12 py-2.5',
        isFull && 'flex min-h-full w-full overflow-y-auto',
        layout === 'slide-in' && 'max-h-[70dvh] overflow-y-auto rounded-2xl',
        layout === 'modal' && cn('max-h-[88dvh] w-full overflow-y-auto rounded-t-3xl sm:rounded-3xl', beside ? 'sm:max-w-3xl' : 'sm:max-w-md'),
      )}
      style={{ background: isOnPicture(popup) ? (paint(background) ?? '#ffffff') : (paint(background, PLAIN) ?? PLAIN.color) }}
    >
      <Backdrop background={background} sizes="(min-width: 640px) 768px, 100vw" />
      {isBehind && (
        <div aria-hidden className="absolute inset-0 -z-10">
          <MediaImage src={image} alt="" fill sizes="(min-width: 640px) 768px, 100vw" className="object-cover" />
          <div className={cn('absolute inset-0', isDark(text_color) ? 'bg-white/70' : 'bg-[rgb(8_6_32/0.55)]')} />
        </div>
      )}
      <div className={cn(isBar ? 'flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-center' : cn('w-full', beside && 'sm:grid sm:grid-cols-[1.15fr_1fr] sm:items-stretch', isFull && 'mx-auto max-w-5xl items-center self-center sm:items-center'))}>
        {isBar ? (
          words
        ) : (
          <>
            {above && <MediaImage src={image} alt="" width={640} height={400} sizes="450px" className={cn('mx-auto w-auto max-w-full object-contain pt-5', layout === 'slide-in' ? 'h-32' : 'h-36 sm:h-52')} />}
            <div className={cn('flex flex-col', layout === 'slide-in' ? 'p-5' : 'p-6 sm:p-9', beside || layout === 'slide-in' ? 'items-start' : 'items-center text-center', beside && 'justify-center')}>{words}</div>
            {beside && (
              <div className={cn('relative min-h-56 sm:min-h-80', image_side === 'left' && 'sm:order-first')}>
                <MediaImage src={image} alt="" fill sizes="(min-width: 640px) 360px, 100vw" className="object-contain object-bottom p-4 pb-0" />
              </div>
            )}
          </>
        )}
      </div>
      <button type="button" onClick={onClose} aria-label={t('common.close')} className={cn('absolute right-2.5 flex size-9 items-center justify-center rounded-full hover:bg-current/15', isBar ? 'top-1/2 -translate-y-1/2' : 'top-2.5 bg-current/8')}>
        <X size={19} aria-hidden />
      </button>
    </div>
  );
}

const PLAIN = { ...SOFT, color: 'var(--color-surface)' };

const FIELD = 'h-12 w-full min-w-0 rounded-field border border-ink-500/40 bg-surface px-3.5 text-base text-ink-950 outline-none placeholder:text-ink-500 focus:ring-3 focus:ring-(--pop-accent)/50';

function SignUp({ popup: { id, form, form_button }, compact, onDone }: { popup: Popup; compact: boolean; onDone: () => void }) {
  const t = useT();
  const messageId = useId();
  const [values, setValues] = useState({ name: '', email: '' });
  const [problem, setProblem] = useState<string | null>(null);
  const { run, pending, error } = useSubmit(
    () => api.post('/newsletter', { email: values.email.trim(), name: values.name.trim() || undefined, source: `popup:${id}`.slice(0, SOURCE_MAX) }),
    () => {
      track('generate_lead', { kind: 'popup' });
      onDone();
    },
  );
  const message = problem ?? error?.fields.email ?? error?.message;
  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const invalid = isEmail(values.email);
    setProblem(invalid);
    if (!invalid) void run();
  }
  return (
    <form data-clarity-mask="true" method="post" onSubmit={onSubmit} noValidate className={cn('w-full', compact ? 'max-w-sm' : 'mt-5 max-w-md')}>
      <div className={cn('flex gap-2', compact ? '[&_input]:h-9' : 'flex-col')}>
        {form === 'email_name' && <input aria-label={t('form.name')} placeholder={t('form.name')} autoComplete="given-name" value={values.name} maxLength={120} onChange={(e) => setValues({ ...values, name: e.target.value })} className={FIELD} />}
        <input
          type="email"
          aria-label={t('footer.email')}
          placeholder={t('footer.email')}
          autoComplete="email"
          value={values.email}
          onChange={(e) => setValues({ ...values, email: e.target.value })}
          aria-invalid={!!message || undefined}
          aria-describedby={message ? messageId : undefined}
          className={FIELD}
        />
        <button type="submit" data-btn disabled={pending} className={cn('flex shrink-0 items-center justify-center rounded-btn bg-(--pop-accent) font-bold text-(--pop-on-accent) transition hover:brightness-110', compact ? 'h-9 px-4 text-[13px]' : 'h-12 px-6 text-base')}>
          {pending ? <Spinner /> : <Tx field="form_button">{form_button}</Tx>}
        </button>
      </div>
      {message && (
        <p id={messageId} role="alert" className="mt-2 rounded-md bg-surface px-2.5 py-1.5 text-[13px] font-medium text-rose-ink">
          {message}
        </p>
      )}
    </form>
  );
}

function Coupon({ code, compact }: { code: string; compact: boolean }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  async function copy() {
    // Where copying is blocked the code can still be read and typed.
    await navigator.clipboard.writeText(code).then(() => setCopied(true)).catch(() => undefined);
  }
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={t('coupon.copy', { code })}
      className={cn('flex items-center gap-3 rounded-lg border-2 border-dashed border-current/50 font-extrabold tracking-wider transition-colors hover:bg-current/8', compact ? 'min-h-8 px-3 text-[13px]' : 'mt-5 min-h-12 px-5 text-lg')}
    >
      {code}
      {copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />}
      <span role="status" className={cn('text-xs font-semibold tracking-normal', !copied && 'sr-only')}>
        {copied && t('coupon.copied')}
      </span>
    </button>
  );
}

function TimeLeft({ end, compact }: { end: number; compact: boolean }): ReactNode {
  const t = useT();
  const now = useNow();
  const left = now === null ? 0 : Math.max(0, Math.floor((end - now) / 1000));
  const units = [
    [Math.floor(left / 86400), t('time.days')],
    [Math.floor((left % 86400) / 3600), t('time.hours')],
    [Math.floor((left % 3600) / 60), t('time.minutes')],
    [left % 60, t('time.seconds')],
  ] as const;
  if (Number.isNaN(end)) return null;
  if (compact) return <span role="timer" className="rounded-md bg-current/12 px-2 py-0.5 text-[13px] font-bold tabular-nums">{units.map(([value]) => String(value).padStart(2, '0')).join(' : ')}</span>;
  return (
    <div role="timer" className="mt-4 flex gap-2">
      {units.map(([value, unit]) => (
        <span key={unit} className="flex min-w-14 flex-col items-center rounded-lg bg-current/10 px-2 py-2">
          <span className="text-xl leading-none font-extrabold tabular-nums">{String(value).padStart(2, '0')}</span>
          <span className="mt-1 text-[11px] leading-none font-semibold opacity-80">{unit}</span>
        </span>
      ))}
    </div>
  );
}
