'use client';

import { Check, Minus, Plus, ShoppingBag, ShoppingBasket, ShoppingCart, Trash2, type LucideIcon } from 'lucide-react';
import { createContext, use, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import type { CartItem, ProductCard } from '@/types/api';
import type { CartButtonDesign, ThemeDesign } from '@/types/design';
import { useCart, type AfterAdding, type CartProduct } from '@/components/providers/cart';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';

export const CART_ICONS: Record<CartButtonDesign['icon'], LucideIcon | null> = { cart: ShoppingCart, bag: ShoppingBag, basket: ShoppingBasket, plus: Plus, none: null };

interface Style {
  cart: CartButtonDesign;
  /** theme.card.button */
  onCard: ThemeDesign['card']['button'];
}
const StyleContext = createContext<Style>({ cart: { style: 'designed', from: null, to: null, text: null, shape: 'designed', icon: 'cart', label: null, attention: 'none', after: 'message' }, onCard: 'icon' });

/** Makes theme.cart known to every "Add to cart" button. Colours and shapes come from globals.css. */
export function CartStyle({ cart, onCard, children }: Style & { children: ReactNode }) {
  const { cart: contents, count, loading, failed, load } = useCart();
  // Buttons that show the number of pieces need the whole cart, not just its size.
  const isMissing = cart.after === 'stepper' && !contents && count > 0 && !loading && !failed;
  useEffect(() => {
    if (isMissing) void load();
  }, [isMissing, load]);
  return <StyleContext value={useMemo(() => ({ cart, onCard }), [cart, onCard])}>{children}</StyleContext>;
}

/** The line of the cart whose number takes the place of the button; undefined while the button is shown. */
export function useCountedLine(productId: number): CartItem | undefined {
  const { cart } = use(StyleContext);
  const { cart: contents } = useCart();
  return cart.after === 'stepper' ? contents?.items.find(({ product, qty }) => product.id === productId && qty > 0) : undefined;
}

/** The small button beside the price of a product card. */
export const ON_CARD =
  'relative z-10 flex size-7 shrink-0 items-center justify-center gap-2 rounded-md bg-linear-to-br from-add-from to-add-to text-btn-ink btn-ring transition after:absolute after:-inset-1.5 hover:brightness-115 active:scale-95';

interface Look {
  place: 'card' | 'main';
  /** Of a main button. */
  size?: 'sm' | 'md' | 'lg';
  full?: boolean;
  /** A main button beside a stronger one: only words with a border as long as the owner has not chosen a style. */
  isSecond?: boolean;
  disabled?: boolean;
  className?: string;
  onBusy?: (isBusy: boolean) => void;
}

interface AddButtonProps extends Look {
  /** Said by screen readers after the words on the button. */
  name?: string;
  /** Words of its own instead of "Add to cart". */
  children?: string;
  onAdd: (after: AfterAdding) => Promise<boolean>;
  ref?: Ref<HTMLButtonElement>;
}

const AFTER: Record<CartButtonDesign['after'], AfterAdding> = { message: 'message', tick: 'message', stepper: 'nothing', drawer: 'drawer' };
const TICK_MS = 1800;

/** A button in the "Add to cart" style of the shop. */
export function AddButton({ place, size = 'md', full, isSecond, disabled, className, onBusy, name, children, onAdd, ref }: AddButtonProps) {
  const t = useT();
  const { cart, onCard } = use(StyleContext);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  useEffect(() => {
    if (state !== 'done') return;
    const timer = setTimeout(() => setState('idle'), TICK_MS);
    return () => clearTimeout(timer);
  }, [state]);

  async function run() {
    setState('busy');
    onBusy?.(true);
    // Several products have no number to count on: the message tells that they are in the cart.
    const isAdded = await onAdd(children && cart.after === 'stepper' ? 'message' : AFTER[cart.after]);
    setState(isAdded && cart.after === 'tick' ? 'done' : 'idle');
    onBusy?.(false);
  }

  const words = children ?? (cart.label ? t.text(cart.label) : t('product.addToCart'));
  const shown = state === 'done' ? t('product.added') : words;
  const isCard = place === 'card';
  // A small button without words cannot do without its icon.
  const isSpare = !CART_ICONS[cart.icon] && isCard && onCard !== 'full';
  const Icon = state === 'done' ? Check : (CART_ICONS[cart.icon] ?? (isSpare ? ShoppingCart : null));
  const pixels = isCard ? 16 : size === 'sm' ? 15 : size === 'md' ? 18 : 19;
  const isPlain = isSecond && cart.style === 'designed';
  const icon = (state !== 'idle' || (Icon && !isPlain)) && (
    <span data-cart-icon={isSpare && state === 'idle' ? 'spare' : ''} className="flex shrink-0">
      {state === 'busy' ? <Spinner size={pixels} /> : Icon && <Icon size={pixels} aria-hidden />}
    </span>
  );
  const shared = {
    ref,
    'data-cart-btn': place,
    'data-cart-state': state === 'idle' ? undefined : state,
    'aria-label': name && `${shown}: ${name}`,
    onClick: run,
  };
  if (isCard) {
    return (
      <button type="button" data-card-part="add" title={shown} disabled={disabled || state === 'busy'} {...shared} className={cn(ON_CARD, className)}>
        {icon}
        <span aria-hidden data-card-part="add-label" className="hidden min-w-0 truncate text-[13px] font-semibold">
          {shown}
        </span>
      </button>
    );
  }
  return (
    <Button size={size} full={full} variant={isPlain ? 'outline' : 'primary'} disabled={disabled || state === 'busy'} aria-busy={state === 'busy' || undefined} {...shared} className={className}>
      {icon}
      {shown}
    </Button>
  );
}

interface CartButtonProps extends Look {
  product: CartProduct & Pick<ProductCard, 'max_per_order' | 'low_stock_left'>;
  qty?: number;
}

/** Puts a product into the cart. If the owner wants it so, the button then becomes − 1 +. */
export function CartButton({ product, qty = 1, ...look }: CartButtonProps) {
  const { add, update } = useCart();
  const line = useCountedLine(product.id);
  const target = useRef<HTMLButtonElement>(null);
  const isMoving = useRef(false);
  const isCounted = !!line;
  // One button takes the place of the other: whoever uses the keyboard stays where they are.
  useEffect(() => {
    if (!isMoving.current) return;
    isMoving.current = false;
    target.current?.focus({ preventScroll: true });
  }, [isCounted]);

  if (!line) {
    return (
      <AddButton
        {...look}
        ref={target}
        name={product.name}
        onAdd={(after) => {
          isMoving.current = after === 'nothing';
          return add(product, qty, after);
        }}
      />
    );
  }
  const max = Math.min(product.max_per_order, product.low_stock_left ?? product.max_per_order);
  return (
    <Counter
      {...look}
      ref={target}
      name={product.name}
      value={line.qty}
      max={max}
      onChange={(next) => {
        isMoving.current = next === 0;
        update(line, next);
      }}
    />
  );
}

const HEIGHTS = { sm: 'min-h-10', md: 'min-h-11', lg: 'min-h-12' } as const;
/** The mark of the keyboard is drawn inside: the rounded corners would cut it off outside. */
const STEP = 'relative flex h-full flex-1 items-center justify-center self-stretch transition-colors hover:bg-black/10 focus-visible:rounded-md focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-current disabled:pointer-events-none disabled:opacity-40';

interface CounterProps extends Look {
  name: string;
  value: number;
  max: number;
  onChange: (qty: number) => void;
  ref?: Ref<HTMLButtonElement>;
}

function Counter({ place, size = 'md', full, className, disabled, name, value, max, onChange, ref }: CounterProps) {
  const isCard = place === 'card';
  const pixels = isCard ? 15 : 18;
  const isLast = value <= 1;
  return (
    <div
      role="group"
      aria-label={`Quantity of ${name}`}
      data-cart-btn={place}
      data-cart-counter
      data-fast-clicks
      data-card-part={isCard ? 'add' : undefined}
      className={cn('relative z-10 inline-flex shrink-0 items-center overflow-clip bg-btn font-semibold text-btn-ink tabular-nums btn-ring', isCard ? 'h-7 w-21 rounded-md text-[13px]' : cn('rounded-btn', HEIGHTS[size], full ? 'w-full' : 'min-w-32'), className)}
    >
      <button type="button" disabled={disabled} aria-label={isLast ? `Remove ${name}` : `Decrease quantity of ${name}`} onClick={() => onChange(value - 1)} className={STEP}>
        {isLast ? <Trash2 size={pixels} aria-hidden /> : <Minus size={pixels} aria-hidden />}
      </button>
      <span aria-live="polite" className="min-w-6 text-center">
        {value}
      </span>
      <button ref={ref} type="button" disabled={disabled || value >= max} aria-label={`Increase quantity of ${name}`} onClick={() => onChange(value + 1)} className={STEP}>
        <Plus size={pixels} aria-hidden />
      </button>
    </div>
  );
}
