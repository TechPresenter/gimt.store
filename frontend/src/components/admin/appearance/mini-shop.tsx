'use client';

import type { CSSProperties } from 'react';
import { inkOn, readable } from '@/lib/design/color';
import { buttonColors } from '@/lib/design/theme';
import { cn } from '@/lib/cn';
import type { ThemeDesign } from '@/types/design';
import { FontText } from '../design/controls/font-picker';

const SHADOWS = { none: 'none', soft: '0 2px 6px rgb(16 17 46 / .08)', strong: '0 6px 14px rgb(16 17 46 / .2)' };

/** The button of a theme, drawn at any size. */
export function buttonStyle({ button, colors }: ThemeDesign, ground: string): CSSProperties {
  const { style, text, radius } = button;
  const { from, to } = buttonColors(button, colors.brand);
  if (style === 'outline') {
    const ink = readable(from);
    return { color: ink, backgroundColor: ground, boxShadow: `inset 0 0 0 1px ${ink}`, borderRadius: radius };
  }
  return { color: text, background: style === 'gradient' ? `linear-gradient(90deg,${from},${to})` : from, borderRadius: radius };
}

interface MiniShopProps {
  theme: ThemeDesign;
  className?: string;
}

/** A small page of the shop in the colours, fonts and shapes of a theme: header, banner, products. */
export function MiniShop({ theme, className }: MiniShopProps) {
  const { colors, fonts, card } = theme;
  const title = { fontWeight: fonts.heading_weight, letterSpacing: `${fonts.heading_spacing / 100}em` };
  const box: CSSProperties = { backgroundColor: colors.surface, borderRadius: Math.min(12, card.radius * 0.7), boxShadow: SHADOWS[card.shadow], border: card.border ? `1px solid ${colors.line}` : undefined };
  return (
    <span aria-hidden className={cn('block overflow-hidden text-left select-none', className)} style={{ backgroundColor: colors.page, color: colors.text }}>
      <span className="block h-1.5" style={{ backgroundColor: theme.colors.brand }} />
      <span className="flex items-center gap-2 px-3 py-2" style={{ backgroundColor: colors.surface, borderBottom: `1px solid ${colors.line}` }}>
        <FontText font={fonts.heading} style={{ ...title, color: colors.heading }} className="text-[11px] leading-none">
          {"Books & more"}
        </FontText>
        <span className="ml-auto h-1 w-5 rounded-full" style={{ backgroundColor: colors.brand }} />
        <span className="h-1 w-4 rounded-full" style={{ backgroundColor: colors.line }} />
        <span className="h-1 w-4 rounded-full" style={{ backgroundColor: colors.line }} />
      </span>
      <span className="block px-3 py-3" style={{ backgroundColor: colors.soft }}>
        <FontText font={fonts.heading} style={{ ...title, color: colors.heading, fontSize: `${(17 * fonts.heading_scale) / 100}px` }} className="block truncate leading-tight">
          Ready for exams
        </FontText>
        <FontText font={fonts.body} className="mt-0.5 block truncate text-[10px]">
          Every class, every subject
        </FontText>
        <span className="mt-2 flex items-center gap-1.5">
          <FontText font={fonts.body} style={buttonStyle(theme, colors.surface)} className="px-2.5 py-1 text-[9.5px] leading-tight font-semibold">
            Shop now
          </FontText>
          <span className="rounded-full px-1.5 py-0.5 text-[8.5px] leading-tight font-bold" style={{ backgroundColor: colors.accent, color: inkOn(colors.accent) }}>
            20% off
          </span>
        </span>
      </span>
      <span className="grid grid-cols-3 gap-2 px-3 py-2.5">
        {[colors.brand, colors.accent, colors.success].map((cover, i) => (
          <span key={cover + String(i)} className="block p-1.5" style={box}>
            <span className="mx-auto block h-7 w-5 rounded-[2px]" style={{ backgroundColor: cover, opacity: 0.85 }} />
            <span className="mt-1.5 block h-1 rounded-full" style={{ backgroundColor: colors.heading, opacity: 0.8 }} />
            <span className="mt-1 flex items-center gap-1">
              <span className="h-1 w-2/5 rounded-full" style={{ backgroundColor: colors.sale }} />
              <span className="size-1 rounded-full" style={{ backgroundColor: colors.star }} />
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}
