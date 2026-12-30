import type { CustomCss as Css } from '@/types/design';

const PARTS: [keyof Css, media: string | undefined][] = [
  ['all', undefined],
  ['desktop', '(min-width: 1024px)'],
  ['tablet', '(min-width: 768px) and (max-width: 1023.98px)'],
  ['phone', '(max-width: 767.98px)'],
];
/** ?plain=1 shows the shop without it, in case somebody has hidden too much. */
const PLAIN = "new URLSearchParams(location.search).get('plain')==='1'&&document.querySelectorAll('style[data-custom-css]').forEach((s)=>{s.disabled=true})";

const partsOf = (css: Css) => PARTS.filter(([part]) => css[part].trim());

/** CSS from Appearance > Custom CSS, after all other styles. A part of its own for each device: an unfinished rule in one cannot reach the next. */
export function CustomCss({ css }: { css: Css }) {
  return partsOf(css).map(([part, media]) => <style key={part} data-custom-css={part} media={media} dangerouslySetInnerHTML={{ __html: css[part] }} />);
}

/** Belongs behind the page; the preview of the editor has no use for it. */
export const PlainSwitch = ({ css }: { css: Css }) => partsOf(css).length > 0 && <script dangerouslySetInnerHTML={{ __html: PLAIN }} />;
