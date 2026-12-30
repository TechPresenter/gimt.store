/** Mirrors backend/src/Support/Isbn.php for feedback while typing. The server decides. */
const clean = (text: string) => text.replace(/[\s-–—]/g, '').toUpperCase();

const checkDigit13 = (digits: string) => String((10 - ([...digits.slice(0, 12)].reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10);
function checkDigit10(digits: string): string {
  const rest = (11 - ([...digits.slice(0, 9)].reduce((sum, d, i) => sum + Number(d) * (10 - i), 0) % 11)) % 11;
  return rest === 10 ? 'X' : String(rest);
}

export interface IsbnState {
  ok: boolean;
  /** null while there is nothing to say. */
  message: string | null;
}

export function checkIsbn(text: string | null): IsbnState {
  const isbn = clean(text ?? '');
  if (!isbn) return { ok: true, message: null };
  if (/^97[89]\d{10}$/.test(isbn)) {
    const expected = checkDigit13(isbn);
    return isbn.endsWith(expected) ? { ok: true, message: 'Valid ISBN-13' } : { ok: false, message: `The last digit should be ${expected}. Compare it with the back cover.` };
  }
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const expected = checkDigit10(isbn);
    return isbn.endsWith(expected) ? { ok: true, message: 'Valid ISBN-10' } : { ok: false, message: `The last digit should be ${expected}. Compare it with the back cover.` };
  }
  if (/[^\dX]/.test(isbn)) return { ok: false, message: 'An ISBN has only digits (and sometimes an X at the end).' };
  if (isbn.length === 13) return { ok: false, message: 'An ISBN-13 starts with 978 or 979.' };
  return { ok: false, message: `${isbn.length} of 13 digits` };
}

/** 978-93-5532-530-3 cannot be split without the publisher table, so only the prefix is set apart. */
export const formatIsbn = (isbn: string) => (isbn.length === 13 ? `${isbn.slice(0, 3)}-${isbn.slice(3)}` : isbn);
