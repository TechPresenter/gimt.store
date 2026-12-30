const MEASURE = /(?<=\d) (?=×|(?:mm|cm|m|ml|L|g|kg|GB|inch)\b)|(?<=×) (?=\d)/g;

/** Keeps words such as "E-books" and measures such as "3 × 3 inch" on one line. */
export const wholeWords = (text: string) =>
  text
    .replace(MEASURE, '\u00a0')
    .split(/(\S+-\S+)/)
    .map((part, i) => (i % 2 ? <span key={i} className="whitespace-nowrap">{part}</span> : part));
