'use client';

import { Check, Minus, Plus, ShoppingCart } from 'lucide-react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { useToast } from '@/components/providers/toast';
import { CART_ICONS } from '@/components/store/cart-button';
import { isSame } from '@/lib/admin/design/paths';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';
import { contrast } from '@/lib/design/color';
import { fontBySlug, fontStack } from '@/lib/design/fonts';
import { cartOf } from '@/lib/design/theme';
import type { ThemeDesign } from '@/types/design';
import { Segmented } from '../../design/controls/parts';
import { WIDE } from '../block';
import { HardToRead } from '../hard-to-read';
import { buttonStyle } from '../mini-shop';
import { SettingsCard } from '../settings-card';

type Place = ThemeDesign['card']['button'];
const PLACES: { value: Place; label: string }[] = [
  { value: 'icon', label: 'Small icon' },
  { value: 'full', label: 'Full width' },
  { value: 'hover', label: 'Over the picture' },
];

/** Everything about the button that puts a product into the cart, on one card. */
export function CartButtonCard() {
  const theme = useEditorState((state) => state.doc.theme);
  return (
    <SettingsCard
      group="cartButton"
      className={WIDE}
      startsOpen
      before={
        <div className="mb-6 grid gap-5">
          <Presets theme={theme} />
          <div className="grid items-start gap-5 @3xl:grid-cols-2">
            <TryIt theme={theme} />
            <OnCards value={theme.card.button} />
          </div>
          <Warning theme={theme} />
        </div>
      }
    />
  );
}

/** Ready buttons in the colours of the shop. Words the owner has typed stay. */
function Presets({ theme }: { theme: ThemeDesign }) {
  const editor = useEditor();
  const toast = useToast();
  const presets = editor.schema.cart_presets;
  if (!presets?.length) return null;
  return (
    <ul className="grid grid-cols-2 gap-2.5 @sm:grid-cols-3 @2xl:grid-cols-5 @4xl:grid-cols-7">
      {presets.map(({ key, label, description, cart: ready, card }) => {
        const cart = { ...ready, label: theme.cart.label };
        const look: ThemeDesign = { ...theme, cart, card: { ...theme.card, button: card } };
        const on = isSame(cart, theme.cart) && card === theme.card.button;
        return (
          <li key={key}>
            <button
              type="button"
              data-cart-preset={key}
              aria-pressed={on}
              disabled={!editor.canEdit}
              onClick={() => {
                editor.apply({ ...editor.state.doc, theme: { ...editor.state.doc.theme, cart, card: { ...editor.state.doc.theme.card, button: card } } }, { label: `Cart button “${label}”` });
                toast.success(`The cart button “${label}” is in your draft. Visitors see it when you publish.`, { label: 'Undo', onClick: () => editor.undo() });
              }}
              className={cn('flex h-full w-full flex-col overflow-hidden rounded-xl border text-left transition disabled:cursor-not-allowed', on ? 'border-brand-600 ring-1 ring-brand-600' : 'border-line enabled:hover:border-brand-400 enabled:hover:shadow-lift')}
            >
              <Ground theme={look} className="flex h-26 items-center justify-center px-2">
                <SmallCard theme={look} />
              </Ground>
              <span className="flex-1 px-2.5 py-2">
                <span className="flex items-center gap-1 text-[13px] font-semibold text-ink-900">
                  {label} {on && <Check size={14} aria-label="In use" className="text-brand-600" />}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-ink-500">{description}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The colours and the font of the shop, and the attributes the rules of the button in globals.css go by. */
function Ground({ theme, className, children }: { theme: ThemeDesign; className?: string; children: ReactNode }) {
  const { colors, fonts, card } = theme;
  const { vars, attributes } = cartOf(theme);
  const body = fontBySlug(fonts.body);
  const style = { ...vars, '--color-surface': colors.surface, '--color-line': colors.line, backgroundColor: colors.soft, color: colors.text, fontFamily: body && fontStack(body) } as CSSProperties;
  return (
    <span {...attributes} data-card-button={card.button === 'icon' ? undefined : 'full'} className={cn('select-none', className)} style={style}>
      {children}
    </span>
  );
}

/** Corners of the small icon as designed; they do not follow the other buttons. */
const ICON_RADIUS = 6;

/** What the rules leave to the other buttons of the shop: their colours and corners. */
function ownStyle(theme: ThemeDesign, isIcon = false): CSSProperties {
  const { borderRadius, ...colours } = buttonStyle(theme, theme.colors.surface);
  return { ...(theme.cart.style === 'designed' ? colours : {}), ...(theme.cart.shape === 'designed' ? { borderRadius: isIcon ? ICON_RADIUS : borderRadius } : {}) };
}

function SmallCard({ theme }: { theme: ThemeDesign }) {
  const { colors, card, cart } = theme;
  const place = card.button;
  const Icon = CART_ICONS[cart.icon] ?? (place === 'icon' ? ShoppingCart : null);
  const words = cart.label ?? 'Add to cart';
  return (
    <span aria-hidden className="relative block w-full max-w-36 p-2" style={{ backgroundColor: colors.surface, borderRadius: Math.min(12, card.radius), border: `1px solid ${colors.line}` }}>
      <span className={cn('block rounded', place === 'hover' ? 'h-10' : 'h-5')} style={{ backgroundColor: colors.soft }}>
        <span className="mx-auto block h-full w-4 rounded-[2px]" style={{ backgroundColor: colors.brand, opacity: 0.8 }} />
      </span>
      <span className="mt-1.5 flex h-5 items-center justify-between text-[11px] font-bold" style={{ color: colors.heading }}>
        ₹420
        {place === 'icon' && Icon && (
          <span data-cart-btn="card" style={ownStyle(theme, true)} className="flex size-6 items-center justify-center">
            <span data-cart-icon className="flex">
              <Icon size={13} />
            </span>
          </span>
        )}
      </span>
      {place !== 'icon' && (
        <span data-cart-btn="card" style={{ ...ownStyle(theme), '--box': '1.6rem' } as CSSProperties} className={cn('mt-1 flex h-7 items-center justify-center gap-1 text-[11px] font-semibold', place === 'hover' && 'absolute! inset-x-1.5 top-5')}>
          {Icon && (
            <span data-cart-icon className="flex">
              <Icon size={12} />
            </span>
          )}
          <span className="truncate">{words}</span>
        </span>
      )}
    </span>
  );
}

const NOTES = { message: 'A short message “Added to cart” appears, with a link to the cart.', tick: 'The tick stays for two seconds, and a short message appears.', stepper: 'Visitors change the number right here.', drawer: 'The cart now opens at the side.' };

/** The button of the product page, to be tried out: the same rules as in the shop. */
function TryIt({ theme }: { theme: ThemeDesign }) {
  const { cart } = theme;
  const [pieces, setPieces] = useState(0);
  const [isClicked, setClicked] = useState(false);
  useEffect(() => {
    if (!isClicked) return;
    const timer = setTimeout(() => setClicked(false), cart.after === 'tick' ? 1800 : 3500);
    return () => clearTimeout(timer);
  }, [isClicked, cart.after]);
  const isCounted = cart.after === 'stepper' && pieces > 0;
  const isDone = isClicked && cart.after === 'tick';
  const Icon = isDone ? Check : CART_ICONS[cart.icon];
  const step = 'flex h-full flex-1 items-center justify-center hover:bg-black/10';
  return (
    <div>
      <p className="mb-2 text-[13px] font-semibold text-ink-900">Try it: product page</p>
      {/* A new key starts the movement again with every change. */}
      <Ground key={`${cart.style} ${cart.attention}`} theme={theme} className="block rounded-xl border border-line p-5">
        {isCounted ? (
          <span role="group" aria-label="Number of pieces" data-cart-btn="main" data-cart-counter style={ownStyle(theme)} className="flex h-12 w-full items-center overflow-clip text-base font-semibold">
            <button type="button" aria-label="One less" onClick={() => setPieces(pieces - 1)} className={step}>
              <Minus size={18} aria-hidden />
            </button>
            {pieces}
            <button type="button" aria-label="One more" onClick={() => setPieces(pieces + 1)} className={step}>
              <Plus size={18} aria-hidden />
            </button>
          </span>
        ) : (
          <button
            type="button"
            data-cart-btn="main"
            data-cart-state={isDone ? 'done' : undefined}
            style={ownStyle(theme)}
            onClick={() => {
              setPieces(1);
              setClicked(true);
            }}
            className="flex h-12 w-full items-center justify-center gap-2.5 px-7 text-base font-semibold transition"
          >
            {Icon && (
              <span data-cart-icon className="flex">
                <Icon size={19} aria-hidden />
              </span>
            )}
            <span className="truncate">{isDone ? 'Added to cart' : (cart.label ?? 'Add to cart')}</span>
          </button>
        )}
      </Ground>
      <p role="status" className="mt-2 min-h-5 text-[13px] text-ink-500">
        {isCounted || isClicked ? NOTES[cart.after] : 'Click it to see what visitors get.'}
      </p>
    </div>
  );
}

function OnCards({ value }: { value: Place }) {
  const editor = useEditor();
  return (
    <div>
      <p className="mb-2 text-[13px] font-semibold text-ink-900">On product cards</p>
      <Segmented label="Place of the button on product cards" options={PLACES} value={value} onChange={(next) => editor.change('theme', 'card.button', next, 'Cart button on product cards')} disabled={!editor.canEdit} />
      <p className="mt-2 text-[13px] text-ink-500">{value === 'icon' ? 'Only the icon, beside the price.' : value === 'full' ? 'A button with words below the price.' : 'Comes up when somebody points at a card. Phones show the small icon.'}</p>
    </div>
  );
}

const READABLE = 4.5;

function Warning({ theme }: { theme: ThemeDesign }) {
  const editor = useEditor();
  if (theme.cart.style === 'designed') return null;
  const isBad = ({ ink, grounds }: ReturnType<typeof cartOf>) => grounds.some((ground) => contrast(ink, ground) < READABLE);
  if (!isBad(cartOf(theme)) || ['outline', 'sweep', 'soft', 'text'].includes(theme.cart.style)) return null;
  const canChoose = theme.cart.text !== null && !isBad(cartOf({ ...theme, cart: { ...theme.cart, text: null } }));
  return (
    <HardToRead fix="Choose it for me" onFix={canChoose && editor.canEdit ? () => editor.change('theme', 'cart.text', null, 'Text colour of the cart button') : undefined}>
      {canChoose ? 'The words are hard to read on this button.' : 'No text colour is easy to read on both colours. Choose two that are closer to each other.'}
    </HardToRead>
  );
}
