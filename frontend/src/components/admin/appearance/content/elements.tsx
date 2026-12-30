'use client';

import { Heart, Search, ShoppingCart, Star } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';
import { inkOn, mix } from '@/lib/design/color';
import { fontBySlug, fontStack } from '@/lib/design/fonts';
import { buttonColors } from '@/lib/design/theme';
import type { ThemeDesign } from '@/types/design';
import { hardToRead, partnersOf } from '../../design/controls/colors';
import { FontText } from '../../design/controls/font-picker';
import { Blocks } from '../block';
import { HardToRead } from '../hard-to-read';
import { buttonStyle } from '../mini-shop';
import { SettingsCard } from '../settings-card';
import { CartButtonCard } from './cart-button';

export function ElementsTab() {
  const theme = useEditorState((state) => state.doc.theme);
  return (
    <Blocks>
      <SettingsCard
        group="button"
        startsOpen
        before={
          <>
            <Buttons theme={theme} />
            <ButtonWarning theme={theme} />
          </>
        }
      />
      <CartButtonCard />
      <SettingsCard group="card" before={<ProductCard theme={theme} />} />
      <SettingsCard group="field" before={<Fields theme={theme} />} />
      <SettingsCard group="badge" before={<Badges theme={theme} />} />
      <SettingsCard group="details" before={<Details theme={theme} />} />
    </Blocks>
  );
}

/** Ground in the colours of the shop for a drawn example. */
function Sample({ theme: { colors, fonts }, className, children }: { theme: ThemeDesign; className?: string; children: ReactNode }) {
  const body = fontBySlug(fonts.body);
  return (
    <div aria-hidden className="mb-5 rounded-xl border border-line p-4 select-none" style={{ backgroundColor: colors.soft, color: colors.text, fontFamily: body && fontStack(body) }}>
      <div className={className}>{children}</div>
    </div>
  );
}

const Buttons = ({ theme }: { theme: ThemeDesign }) => (
  <Sample theme={theme} className="flex flex-wrap items-center gap-3">
    <span style={buttonStyle(theme, theme.colors.surface)} className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold">
      <ShoppingCart size={17} /> Add to cart
    </span>
    <span style={buttonStyle({ ...theme, button: { ...theme.button, style: 'outline', from: theme.colors.brand } }, theme.colors.surface)} className="px-5 py-2.5 text-sm font-semibold">
      Look inside
    </span>
    <span style={buttonStyle(theme, theme.colors.surface)} className="px-3.5 py-1.5 text-[13px] font-semibold">
      Apply
    </span>
  </Sample>
);

/** Text that disappears on the colours of the button, with white or dark letters as the way out. */
function ButtonWarning({ theme: { button, colors } }: { theme: ThemeDesign }) {
  const editor = useEditor();
  const grounds = partnersOf('text', { ...button, ...buttonColors(button, colors.brand) });
  if (!hardToRead(button.text, grounds)) return null;
  const better = (['#ffffff', '#10112e'] as const).find((ink) => !hardToRead(ink, grounds));
  return (
    <HardToRead
      fix={better === '#ffffff' ? 'Use white text' : 'Use dark text'}
      onFix={better && editor.canEdit ? () => editor.change('theme', 'button.text', better, 'Text colour of the buttons') : undefined}
      className="mb-5"
    >
      {better ? 'The text is hard to read on this button.' : 'No text colour is easy to read on both colours. Choose two that are closer to each other.'}
    </HardToRead>
  );
}

const SHADOWS = { none: 'none', soft: '0 1px 2px rgb(46 26 140 / .05), 0 6px 18px rgb(46 26 140 / .08)', strong: '0 2px 4px rgb(46 26 140 / .08), 0 12px 28px rgb(46 26 140 / .2)' };

function ProductCard({ theme }: { theme: ThemeDesign }) {
  const { colors, card, fonts } = theme;
  return (
    <Sample theme={theme}>
      <div className="mx-auto w-44 p-3" style={{ backgroundColor: colors.surface, borderRadius: card.radius, boxShadow: SHADOWS[card.shadow], border: `1px solid ${card.border ? colors.line : 'transparent'}` }}>
        <div className="relative flex h-24 items-center justify-center rounded-lg" style={{ backgroundColor: colors.soft }}>
          <span className="h-19 w-14 rounded-sm shadow-card" style={{ backgroundImage: `linear-gradient(140deg,${colors.brand},${mix(colors.brand, '#000000', 0.35)})` }} />
          {card.show_wishlist && (
            <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full" style={{ backgroundColor: colors.surface, color: colors.sale }}>
              <Heart size={13} />
            </span>
          )}
        </div>
        <FontText font={fonts.heading} style={{ color: colors.heading, fontWeight: fonts.heading_weight }} className="mt-2.5 block truncate text-[13px]">
          Physics for JEE
        </FontText>
        {card.show_author && <span className="block text-[11px]">H. C. Verma</span>}
        {card.show_rating && (
          <span className="mt-0.5 flex items-center gap-1 text-[11px]">
            <Star size={12} fill={colors.star} stroke={colors.star} /> 4.6
          </span>
        )}
        <span className="mt-1 flex items-center gap-1.5 text-[13px] font-bold" style={{ color: colors.heading }}>
          ₹420 {card.show_discount && <span className="text-[11px]" style={{ color: colors.success }}>20% off</span>}
          {card.button === 'icon' && (
            <span style={buttonStyle(theme, colors.surface)} className="ml-auto flex size-7 items-center justify-center">
              <ShoppingCart size={14} />
            </span>
          )}
        </span>
        {card.button !== 'icon' && (
          <span style={buttonStyle(theme, colors.surface)} className={cn('mt-2 block py-1.5 text-center text-xs font-semibold', card.button === 'hover' && 'opacity-60')}>
            Add to cart
          </span>
        )}
      </div>
    </Sample>
  );
}

const HEIGHTS = { compact: 36, designed: 42, tall: 50 };

function Fields({ theme }: { theme: ThemeDesign }) {
  const { colors, elements } = theme;
  const { radius, height, style } = elements.field;
  const box: CSSProperties = {
    height: HEIGHTS[height],
    borderRadius: radius,
    border: `${elements.line_width}px solid ${style === 'filled' ? 'transparent' : colors.line}`,
    backgroundColor: style === 'filled' ? mix(colors.surface, colors.brand, 0.07) : colors.surface,
  };
  return (
    <Sample theme={theme} className="grid gap-2.5">
      <span style={box} className="flex items-center gap-2 px-3 text-sm">
        <Search size={16} style={{ color: colors.brand }} /> Search books…
      </span>
      <span style={{ ...box, borderColor: colors.brand, boxShadow: `0 0 0 3px ${colors.brand}26` }} className="flex items-center px-3 text-sm">
        <span style={{ color: colors.heading }}>226001</span>
        <span className="ml-px h-4 w-px animate-pulse" style={{ backgroundColor: colors.heading }} />
      </span>
    </Sample>
  );
}

function Badges({ theme }: { theme: ThemeDesign }) {
  const { colors, elements } = theme;
  const { radius, style } = elements.badge;
  const look = (color: string): CSSProperties =>
    style === 'solid' ? { backgroundColor: color, color: inkOn(color) } : style === 'outline' ? { color, boxShadow: `inset 0 0 0 1px ${color}` } : { backgroundColor: mix(colors.surface, color, 0.13), color };
  return (
    <Sample theme={theme} className="flex flex-wrap gap-2.5">
      {([['New', colors.brand], ['20% OFF', colors.sale], ['In stock', colors.success]] as const).map(([text, color]) => (
        <span key={text} style={{ ...look(color), borderRadius: radius }} className="px-2.5 py-1 text-xs font-bold">
          {text}
        </span>
      ))}
    </Sample>
  );
}

function Details({ theme }: { theme: ThemeDesign }) {
  const { colors, elements, fonts } = theme;
  const { heading_mark: mark, shadow, line_width: width, link_underline: underline } = elements;
  const side = <span className="flex-1" style={{ height: width, backgroundColor: colors.line }} />;
  return (
    <Sample theme={theme} className="grid gap-3.5">
      <span className="grid justify-items-center gap-1.5">
        <span className="flex w-full items-center gap-3">
          {mark === 'designed' && side}
          <FontText font={fonts.heading} style={{ color: colors.heading, fontWeight: fonts.heading_weight }} className="mx-auto text-base">
            New arrivals
          </FontText>
          {mark === 'designed' && side}
        </span>
        {mark === 'line' && <span className="h-0.75 w-10 rounded-full" style={{ backgroundColor: colors.brand }} />}
      </span>
      <span className="flex items-center gap-4 rounded-xl p-3 text-[13px]" style={{ backgroundColor: colors.surface, border: `${width}px solid ${colors.line}`, boxShadow: `0 ${shadow * 0.08}px ${shadow * 0.2}px rgb(46 26 140 / ${shadow * 0.0014})` }}>
        <span className="flex gap-2.5" style={{ color: colors.brand }}>
          {[Heart, ShoppingCart, Star].map((Icon, i) => (
            <Icon key={i} size={20} strokeWidth={elements.icon.stroke} />
          ))}
        </span>
        <span style={{ color: colors.brand, textDecoration: underline === 'always' ? 'underline' : 'none', textUnderlineOffset: 3 }} className="ml-auto font-medium">
          Read more
        </span>
      </span>
    </Sample>
  );
}
