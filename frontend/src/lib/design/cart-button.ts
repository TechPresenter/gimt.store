import type { CartButtonDesign, Hex, ThemeDesign } from '@/types/design';
import { contrast, inkOn, lighter, mix, readable } from './color';

export interface CartLook {
  /** Custom properties the rules for "data-cart-btn" in globals.css read; empty while the button is like all others. */
  vars: Record<`--cart-${string}`, Hex>;
  attributes: Record<`data-cart-${string}`, string>;
  /** The words, and the colours they stand on. */
  ink: Hex;
  grounds: Hex[];
}

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
/** A half-typed colour in the editor counts as none. */
const colour = (value: Hex | null) => (value && HEX.test(value) ? value.slice(0, 7).toLowerCase() : null);
const worst = (ink: Hex, grounds: Hex[]) => Math.min(...grounds.map((ground) => contrast(ink, ground)));
const READABLE = 4.5;
const INKS: Hex[] = ['#ffffff', '#0b0b2b'];

/** Styles whose words stand on the page instead of on a filled button. */
const DRAWN = new Set<CartButtonDesign['style']>(['outline', 'sweep', 'soft', 'text']);

/** Colours of the "Add to cart" button. Whatever the owner leaves open is chosen so that the words can be read. */
export function cartLook(cart: CartButtonDesign, button: Pick<ThemeDesign['button'], 'from' | 'to' | 'text'>, { brand, surface }: Pick<ThemeDesign['colors'], 'brand' | 'surface'>): CartLook {
  const attributes: CartLook['attributes'] = {};
  if (cart.style !== 'designed') attributes['data-cart-style'] = cart.style;
  if (cart.shape !== 'designed') attributes['data-cart-shape'] = cart.shape;
  if (cart.attention !== 'none') attributes['data-cart-attention'] = cart.attention;
  if (cart.style === 'designed') return { vars: {}, attributes, ink: button.text, grounds: [button.from, button.to] };

  const own = colour(cart.from);
  const isDrawn = DRAWN.has(cart.style);
  // Lines in a light yellow or orange would hardly be seen on white: those styles then take the main colour of the shop.
  const from = own ?? (isDrawn && contrast(button.from, surface) < 3 ? brand : button.from).slice(0, 7);
  const away = (hex: Hex, by: number) => lighter(hex, inkOn(hex) === '#ffffff' ? -by : by);
  const to = colour(cart.to) ?? (own || isDrawn ? away(from, 0.08) : button.to.slice(0, 7));
  const grounds = cart.style === 'gradient' || cart.style === 'glow' ? [from, to] : [from];
  const best = INKS.reduce((a, b) => (worst(b, grounds) > worst(a, grounds) ? b : a));
  const ink = colour(cart.text) ?? (!own && !isDrawn && worst(button.text, grounds) >= READABLE ? button.text.slice(0, 7) : best);
  /** A step further from the colour of the words. */
  const pointed = (hex: Hex) => lighter(hex, contrast(ink, '#ffffff') < contrast(ink, '#000000') ? -0.05 : 0.04);
  const deep = lighter(from, -0.09);
  const pale = mix(surface, from, 0.13);
  const paler = mix(surface, from, 0.22);
  return {
    attributes,
    ink,
    grounds,
    vars: {
      '--cart-from': from,
      '--cart-to': to,
      '--cart-from-hover': pointed(from),
      '--cart-to-hover': pointed(to),
      '--cart-ink': ink,
      '--cart-deep': deep,
      '--cart-deep-ink': contrast(ink, deep) >= 3 ? ink : inkOn(deep),
      '--cart-line': readable(from, surface),
      '--cart-pale': pale,
      '--cart-pale-hover': paler,
      '--cart-pale-ink': readable(from, paler),
    },
  };
}
