/** Width of a text in Arial, which Google uses on a computer. The same numbers as backend/src/Seo/TextWidth.php. */
export const TITLE_MAX = 580;
export const DESCRIPTION_MAX = 920;

const WIDTHS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500,
  556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const OTHERS: Record<string, number> = { '–': 556, '—': 1000, '…': 1000, '‘': 222, '’': 222, '“': 333, '”': 333, '•': 350, '·': 333, '₹': 556, '×': 584 };

function charWidth(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (code >= 32 && code <= 126) return WIDTHS[code - 32] ?? 0;
  if (char in OTHERS) return OTHERS[char] ?? 0;
  // Vowel signs above and below a letter take no room of their own.
  if (/\p{Mn}/u.test(char)) return 0;
  return code >= 0x2e80 ? 1000 : 600;
}

const measure = (text: string, size: number) => Math.round(([...text].reduce((sum, char) => sum + charWidth(char), 0) * size) / 1000);
export const titleWidth = (text: string) => measure(text, 20);
export const descriptionWidth = (text: string) => measure(text, 14);

/** What Google shows of a text that is too wide: whole words and "…". */
export function cutTo(text: string, max: number, width: (text: string) => number): string {
  if (width(text) <= max) return text;
  const words = text.split(' ');
  while (words.length > 1 && width(`${words.join(' ')} …`) > max) words.pop();
  return `${words.join(' ')} …`;
}

/** Own titles are written without the name of the shop; it is added when it fits. */
export function withStore(title: string, store: string): string {
  const long = `${title} | ${store}`;
  return title.toLowerCase().includes(store.toLowerCase()) || titleWidth(long) > TITLE_MAX ? title : long;
}
