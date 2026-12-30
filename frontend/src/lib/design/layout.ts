import type { Device, ElementsDesign, FloatingDesign, LayoutDesign, PerDevice, ThemeDesign } from '@/types/design';
import { DEFAULT_DOC } from './defaults';
import { fits } from './devices';

const { layout: LAYOUT, elements: ELEMENTS } = DEFAULT_DOC.theme;
/** Which windows a value for tablets or phones is for; the one for computers stands before them. */
const WINDOWS: [Device, media: string | null][] = [
  ['desktop', null],
  ['tablet', '(max-width:1023.98px)'],
  ['phone', '(max-width:767.98px)'],
];
const TEXT_SIZES = { xs: 0.75, sm: 0.875, base: 1, lg: 1.125, xl: 1.25, '2xl': 1.5, '3xl': 1.875, '4xl': 2.25, '5xl': 3 };
const FIELD_HEIGHTS = { compact: 40, designed: 44, tall: 52 };
/** Height of header and menu together, for what stops below them. */
const HEAD_PX = { designed: 136, stacked: 176, compact: 84 };

export const round = (value: number) => Math.round(value * 10000) / 10000;
const inWindow = (media: string | null, vars: string[]) => (vars.length ? (media ? `@media ${media}{:root{${vars.join(';')}}}` : `:root{${vars.join(';')}}`) : '');
const isSame = <T>(a: PerDevice<T>, b: PerDevice<T>) => a.desktop === b.desktop && a.tablet === b.tablet && a.phone === b.phone;

/** A setting with a value for each device; nothing while all three are as designed. */
function perDevice<T>(value: PerDevice<T>, designed: PerDevice<T>, vars: (value: T) => string[]): string {
  if (isSame(value, designed)) return '';
  return WINDOWS.map(([device, media]) => inWindow(media, vars(value[device]))).join('');
}

/** Products in a row: `desktop` counts on wide screens, and every step down in width takes one away, as in the original design. */
function columnsCss({ desktop, tablet, phone }: LayoutDesign['listing']['columns']): string {
  const fewer = (by: number) => Math.max(Math.min(2, desktop), desktop - by);
  const steps: [number, string | null][] = [
    [desktop, null], [fewer(1), '(max-width:1535.98px)'], [fewer(2), '(max-width:1279.98px)'], [tablet, '(max-width:1023.98px)'], [phone > 1 ? phone + 1 : 1, '(max-width:767.98px)'], [phone, '(max-width:639.98px)'],
  ];
  return steps.map(([columns, media]) => inWindow(media, [`--cols:${columns}`])).join('');
}

/** Rules for theme.layout and the text sizes, for every device; empty for the original design. */
export function layoutCss({ layout, fonts, elements }: ThemeDesign): string {
  const scaled = (scale: PerDevice<number>, own: number): PerDevice<number> => ({ desktop: (scale.desktop * own) / 10000, tablet: (scale.tablet * own) / 10000, phone: (scale.phone * own) / 10000 });
  const ONE = { desktop: 1, tablet: 1, phone: 1 };
  const root: string[] = [];
  if (layout.width !== LAYOUT.width) root.push(`--shell:${layout.width}px`);
  if (layout.header !== 'designed') root.push(`--head-row:${HEAD_PX[layout.header]}px`);
  if (elements.field.height !== 'designed') root.push(`--field-h:${FIELD_HEIGHTS[elements.field.height]}px`);
  if (elements.field.radius !== ELEMENTS.field.radius) root.push(`--radius-field:${elements.field.radius}px`, `--radius-search:${elements.field.radius}px`);
  if (elements.badge.radius !== ELEMENTS.badge.radius) root.push(`--radius-badge:${elements.badge.radius}px`);
  if (elements.icon.stroke !== ELEMENTS.icon.stroke) root.push(`--icon-stroke:${elements.icon.stroke}`);
  if (elements.line_width !== ELEMENTS.line_width) root.push(`--line-w:${elements.line_width}px`);
  if (elements.scrollbar === 'brand') root.push('scrollbar-color:var(--color-brand-400) var(--color-soft)');
  return [
    inWindow(null, root),
    perDevice(layout.gutter, LAYOUT.gutter, (px) => [`--gutter:${px}px`]),
    perDevice(layout.spacing, LAYOUT.spacing, (percent) => [`--air:${percent / 100}`]),
    perDevice(scaled(layout.heading, fonts.heading_scale), ONE, (scale) => [`--hs-theme:${round(scale)}`]),
    perDevice(scaled(layout.body, fonts.body_scale), ONE, (scale) => [`--fs:${round(scale)}`, ...Object.entries(TEXT_SIZES).map(([name, rem]) => `--text-${name}:${round(rem * scale)}rem`)]),
    isSame(layout.listing.columns, LAYOUT.listing.columns) ? '' : columnsCss(layout.listing.columns),
    elements.scrollbar === 'brand' ? '::selection{background:var(--color-brand-600);color:var(--color-on-brand)}' : '',
  ].join('');
}

/** Options of theme.layout and theme.elements that change more than a value: name, value, designed value. */
export const layoutOptions = ({ listing, product }: LayoutDesign, elements: ElementsDesign): [name: string, value: string | boolean, designed: string | boolean][] => [
  ['cols', !isSame(listing.columns, LAYOUT.listing.columns), false],
  ['filters', listing.filters, LAYOUT.listing.filters],
  ['gallery', product.gallery, LAYOUT.product.gallery],
  ['buy-box', product.sticky_buy_box, LAYOUT.product.sticky_buy_box],
  ['field-style', elements.field.style, ELEMENTS.field.style],
  ['badge-style', elements.badge.style, ELEMENTS.badge.style],
  ['icon-stroke', elements.icon.stroke !== ELEMENTS.icon.stroke, false],
  ['heading-mark', elements.heading_mark, ELEMENTS.heading_mark],
  ['links', elements.link_underline, ELEMENTS.link_underline],
];

/** Room at the edges of the window that depends on what stays there: the header and the row of buttons for the thumb. */
export function edgesCss({ header, tabs }: FloatingDesign['sticky'], layout: LayoutDesign['header']): string {
  const has = (device: Device) => tabs.items.length > 0 && fits(tabs.show, device);
  const { sticky } = DEFAULT_DOC.floating;
  return [
    perDevice({ desktop: header.desktop !== 'no', tablet: header.tablet !== 'no', phone: header.phone !== 'no' }, { desktop: true, tablet: true, phone: true }, (stays) => [`--head-row:${stays ? HEAD_PX[layout] : 16}px`]),
    perDevice({ desktop: has('desktop'), tablet: has('tablet'), phone: has('phone') }, { desktop: fits(sticky.tabs.show, 'desktop'), tablet: fits(sticky.tabs.show, 'tablet'), phone: fits(sticky.tabs.show, 'phone') }, (shown) => [`--tabbar:${shown ? '3.5rem' : '0px'}`]),
  ].join('');
}
