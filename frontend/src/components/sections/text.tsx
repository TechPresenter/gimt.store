'use client';

import { wholeWords } from '@/components/ui/whole-words';
import { useT } from '@/lib/i18n';

/** Title of a banner with its highlighted words in the highlight colour. The word before them stays on the same line. */
export function BannerTitle({ title, highlight, color }: { title: string; highlight?: string | null; color?: string }) {
  const t = useT();
  const text = t.text(title);
  const words = highlight ? t.text(highlight) : '';
  const at = words ? text.indexOf(words) : -1;
  if (at < 0) return wholeWords(text);
  return (
    <>
      {wholeWords(text.slice(0, at).replace(/ $/, '\u00a0'))}
      <span className={color ? undefined : 'text-sun-400'} style={{ color }}>
        {words}
      </span>
      {wholeWords(text.slice(at + words.length))}
    </>
  );
}

/** Ties "at" and "for a" to the words after them, so that a line never ends with one. */
export function Tied({ children }: { children: string }) {
  return useT()
    .text(children)
    .replace(/ (at|for a|for) /g, (words) => ` ${words.trim().replace(' ', '\u00a0')}\u00a0`);
}

/** Breaks a short name into two lines of about equal length, "&" staying on the first. Pass `slug` for names of the catalogue. */
export function TwoLines({ text, slug }: { text: string; slug?: string }) {
  const t = useT();
  const words = (slug ? t.nameOf(slug, text) : t.text(text)).split(' ');
  const lines = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')] as const);
  const length = (pair: readonly [string, string]) => Math.max(pair[0].length, pair[1].length);
  const [first, second] = lines.sort((a, b) => length(a) - length(b))[0] ?? [words.join(' '), ''];
  return (
    <>
      {first} {second && <br />}
      {second}
    </>
  );
}
