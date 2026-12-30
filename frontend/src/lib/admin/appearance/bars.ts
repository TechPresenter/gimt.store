import { DEFAULT_DOC } from '@/lib/design/defaults';
import type { Background, DesignDoc } from '@/types/design';

const { header: { topbar: TOPBAR }, footer: FOOTER } = DEFAULT_DOC;
const isOwn = ({ type, color, from, to }: Background) => (type === 'color' && !!color) || (type === 'gradient' && !!(from || to));

/** The thin bar at the top or the footer has colours of its own, so the colours of the theme do not reach it. */
export const hasOwnBars = ({ header, footer }: DesignDoc) => [header.topbar, footer, footer.trust].some(({ background }) => isOwn(background));

/** Those bars in their designed colours, which follow the theme. Pictures stay. */
export function withThemedBars(doc: DesignDoc): DesignDoc {
  const { header, footer } = doc;
  return {
    ...doc,
    header: isOwn(header.topbar.background) ? { ...header, topbar: { ...header.topbar, background: TOPBAR.background, text: TOPBAR.text } } : header,
    footer: {
      ...footer,
      ...(isOwn(footer.background) && { background: FOOTER.background, text: FOOTER.text, accent: FOOTER.accent }),
      ...(isOwn(footer.trust.background) && { trust: { ...footer.trust, background: FOOTER.trust.background } }),
    },
  };
}
