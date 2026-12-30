/** Name of one row, from the label of its list: "Menu entries" → "menu entry", "Only on these pages" → "page". */
export function singular(label: string): string {
  const words = label.toLowerCase().split(' ');
  const noun = words.includes('these') ? (words.at(-1) ?? '') : words.join(' ');
  if (/ies$/.test(noun)) return noun.replace(/ies$/, 'y');
  if (/(ch|sh|x|ss)es$/.test(noun)) return noun.slice(0, -2);
  return /[^s]s$/.test(noun) ? noun.slice(0, -1) : 'entry';
}
