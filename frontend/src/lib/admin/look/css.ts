import type { AdminLook } from '@/types/appearance';
import type { Hex, ThemeDesign } from '@/types/design';
import { contrast, inkOn, lighter, mix, readable } from '@/lib/design/color';
import { DEFAULT_DOC } from '@/lib/design/defaults';
import { themeOutput } from '@/lib/design/theme';
import { STANDARD_LOOK as STANDARD } from './standard';

const BASE = DEFAULT_DOC.theme;
/** Greys of app/admin/panel.css that the theme of the shop would tint with the main colour. */
const GREYS: Record<string, Hex> = { line: '#e8eaf3', soft: '#f4f6fb' };
const SIDE_WIDTH = { narrow: 208, designed: 232, wide: 268 } as const;
const WHITE = '#ffffff';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const clear = (hex: Hex, share: number) => `color-mix(in srgb,${hex} ${share}%,transparent)`;
const declare = (values: Record<string, string>) => Object.entries(values).map(([name, value]) => `--${name}:${value}`).join(';');
/** Light enough for the running text on it. */
function lightGround(hex: Hex): Hex {
  let color = hex;
  for (let i = 0; i < 40 && contrast('#4a4b68', color) < 5; i++) color = lighter(color, 0.02);
  return color;
}

/** Light and dark end of the gradient on buttons and on a bar in the main colour. Words on both are white. */
function gradientOf({ accent }: AdminLook): [Hex, Hex] {
  const from = readable(lighter(accent, 0.03), WHITE);
  return [from, lighter(from, -0.08)];
}

/** The parts panel and shop have in common, as a theme of the shop. */
const asTheme = (look: AdminLook): ThemeDesign => {
  const [from, to] = gradientOf(look);
  return {
    ...BASE,
    colors: { ...BASE.colors, brand: look.brand },
    button: { ...BASE.button, style: look.button.style, radius: look.button.radius, ...(look.button.style === 'gradient' && look.accent !== STANDARD.accent && { from, to }) },
    fonts: { ...BASE.fonts, heading: look.fonts.heading, body: look.fonts.body, heading_scale: look.fonts.scale, body_scale: look.fonts.scale },
    card: { ...BASE.card, radius: (look.card.radius / STANDARD.card.radius) * BASE.card.radius, shadow: look.card.shadow === 'strong' ? 'strong' : 'none' },
  };
};

/** Ground, words and menus of the sidebar. Words that would be hard to read get the clearer of black and white. */
function sidebar({ sidebar: side, brand }: AdminLook): Record<string, string> {
  if (side.style === 'light') {
    return {
      'color-side': WHITE,
      'color-side-ink': '#10112e',
      'color-side-line': '#e3e5f0',
      'color-side-on': mix(brand, WHITE, 0.91),
      'color-side-on-ink': readable(brand, mix(brand, WHITE, 0.91)),
      'side-ground': WHITE,
    };
  }
  const to = side.style === 'solid' ? side.from : side.to;
  const ink = Math.min(contrast(side.text, side.from), contrast(side.text, to)) >= 4.5 ? side.text : inkOn(side.from);
  const image = side.style === 'image' && side.image ? `linear-gradient(180deg,${clear(side.from, 78)},${clear(side.from, 90)}),url("${encodeURI(side.image)}") center/cover` : null;
  return {
    'color-side': side.from,
    'color-side-ink': ink,
    'color-side-line': clear(ink, 18),
    'color-side-on': clear(ink, 15),
    'color-side-on-ink': ink,
    'side-ground': image ?? (side.style === 'solid' ? side.from : `linear-gradient(180deg,${side.from},${to})`),
  };
}

/** The bar at the top on another ground than white. */
function topbar({ topbar: style }: AdminLook, active: Hex, activeTo: Hex): Record<string, string> {
  if (style === 'glass') return { 'bar-ground': 'color-mix(in srgb,var(--color-panel) 62%,transparent)', 'color-bar-line': 'transparent' };
  if (style === 'white') return {};
  return {
    'bar-ground': `linear-gradient(90deg,${active},${activeTo})`,
    'color-bar-ink': WHITE, 'color-bar-line': 'transparent', 'color-bar-hover': clear(WHITE, 16), 'color-bar-edge': clear(WHITE, 45),
  };
}

const loginGround = ({ login: { background: b }, sidebar: { from, to } }: AdminLook): Record<string, string> => {
  // Words on it are white, whatever was chosen.
  const deep = (hex: Hex) => readable(hex, WHITE);
  if (b.type === 'color') return { 'login-ground': deep(b.color ?? from) };
  if (b.type === 'image' && b.image) return { 'login-ground': `linear-gradient(${clear(b.overlay ?? '#0b0b2b', Math.max(55, b.overlay_opacity))} 0 0),url("${encodeURI(b.image)}") center/cover` };
  if (b.from || b.to || !same([from, to], [STANDARD.sidebar.from, STANDARD.sidebar.to])) return { 'login-ground': `linear-gradient(${b.angle}deg,${deep(b.from ?? from)},${deep(b.to ?? to)})` };
  return {};
};

/** Style sheet of a look: only what differs from the original design. Texts stay readable, whatever colours come in. */
export function lookCss(look: AdminLook): string {
  const changed = (key: keyof AdminLook) => !same(look[key], STANDARD[key]);
  const [active, activeTo] = changed('accent') ? gradientOf(look) : ['#9021f7', '#6d1fdb'];
  const charts = look.charts.map((color, i) => [`chart-${i + 1}`, color] as const);

  const values: Record<string, string> = {
    ...Object.fromEntries(Object.entries(GREYS).map(([name, hex]) => [`color-${name}`, hex])),
    ...(changed('page') && { 'color-panel': lightGround(look.page) }),
    ...(changed('accent') && { 'color-accent': readable(look.accent, WHITE, 3), 'color-accent-ink': readable(look.accent, WHITE), 'color-active': active, 'color-active-to': activeTo }),
    ...(changed('sidebar') && { 'side-width': `${SIDE_WIDTH[look.sidebar.width]}px`, ...((look.sidebar.style !== 'gradient' || !same({ ...look.sidebar, width: '', show_card: true }, { ...STANDARD.sidebar, width: '' })) && sidebar(look)) }),
    ...((changed('accent') || changed('sidebar')) && { 'color-side-dot': look.sidebar.style === 'light' ? active : mix(active, WHITE, 0.45) }),
    ...topbar(look, active, activeTo),
    ...(changed('card') && { 'radius-panel': `${look.card.radius}px`, ...(look.card.shadow === 'none' && { 'shade-card': '0 0 #0000' }) }),
    ...(changed('charts') && Object.fromEntries(charts)),
    ...loginGround(look),
  };

  return [
    themeOutput(asTheme(look)).css,
    Object.keys(values).length && `:root{${declare(values)}}`,
    !look.card.border && '.rounded-card,.rounded-panel{border-color:transparent}',
    !look.motion && ':is(*,::before,::after){animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}',
  ]
    .filter(Boolean)
    .join('');
}
