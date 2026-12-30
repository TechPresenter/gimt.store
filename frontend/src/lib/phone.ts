import table from './phone-countries.json';

/*
 * Mobile numbers of every country. An Indian number is stored as its 10 digits, any other as "+447911123456".
 * The same rules as backend/src/Support/Phone.php; tools/checks/phone.mjs compares the two.
 */
export type Country = keyof typeof table;
/** Country code, digit in front inside the country, digits of a mobile number, how its numbers start when it shares the code of a larger country. */
type Row = [code: string, trunk: string, lengths: number[], start?: string];

export const HOME: Country = 'IN';
const ROWS = table as unknown as Record<Country, Row>;
/** In the order of the picture with the flags. */
export const COUNTRIES = Object.keys(table) as Country[];
/** "+44" */
export const codeOf = (country: Country) => `+${ROWS[country][0]}`;

/** The digits with a "+" in front if there was one. Everything else goes: spaces, brackets, "tel:", the name that was copied along. */
const digitsOnly = (text: string) => (/^[^\d+]*\+/.test(text) ? '+' : '') + text.replace(/\D/g, '');

/** "+44 7911…" and "0044 7911…" name their country; null when the text does not, or not yet. */
export function readCode(text: string): { country: Country; rest: string } | null {
  const start = /^[^\d+]*(?:\+|00)\D*(\d{1,3})/.exec(text);
  if (!start) return null;
  const digits = start[1]!;
  for (let length = 1; length <= digits.length; length++) {
    const same = COUNTRIES.filter((country) => ROWS[country][0] === digits.slice(0, length));
    if (!same.length) continue;
    const rest = text.slice(start[0].length - digits.length + length).replace(/^[\s\p{Z}\p{Pd}\p{Cf}).]+/u, '');
    const number = rest.replace(/\D/g, '');
    const country = same.find((one) => ROWS[one][3] && new RegExp(`^(?:${ROWS[one][3]})`).test(number)) ?? same.find((one) => !ROWS[one][3])!;
    return { country, rest };
  }
  return null;
}

/** How the number is stored, or null when it is no mobile number. A number without a code is an Indian one. */
export function parsePhone(text: string): string | null {
  const clean = digitsOnly(text);
  const named = readCode(clean);
  let number = named ? named.rest : clean;
  if (!/^\d+$/.test(number)) return null;
  const country = named?.country ?? HOME;
  if (country === HOME) {
    number = number.replace(/^(91|0)(?=\d{10}$)/, '');
    return /^[6-9]\d{9}$/.test(number) ? number : null;
  }
  const [code, trunk, lengths] = ROWS[country];
  const fits = (length: number) => lengths.includes(length);
  const isZero = trunk.startsWith('0');
  if (trunk && number.startsWith(trunk) && fits(number.length - trunk.length) && (isZero || !fits(number.length))) number = number.slice(trunk.length);
  return fits(number.length) && !(isZero && number.startsWith('0')) ? `+${code}${number}` : null;
}

/** For sending: the stored form, or the text as it is, which the API then refuses. */
export const normalizePhone = (text: string) => parsePhone(text) ?? text.trim();

/** "+919876543210", for links to WhatsApp; null when it is no mobile number. */
export function toE164(text: string): string | null {
  const phone = parsePhone(text);
  return phone && (phone.startsWith('+') ? phone : `${codeOf(HOME)}${phone}`);
}

/** "+91 98765 43210", "+44 7911123456"; anything else stays as it is. */
export function readablePhone(text: string): string {
  const phone = parsePhone(text);
  if (!phone) return text;
  const named = readCode(phone);
  return named ? `${codeOf(named.country)} ${named.rest}` : `${codeOf(HOME)} ${phone.slice(0, 5)} ${phone.slice(5)}`;
}

/**
 * The support phone as visitors read it, for saving. It may also be a landline, toll-free or short number, or have an
 * extension or a second number behind it. Only a number that is complete without its code gets the +91; what starts
 * with 0, 1800, 1860 or 1600 is dialled as it is.
 */
export function publicPhone(typed: string): string {
  if (readCode(typed)) return typed.trim();
  // "Mob: 96254 46477": the code belongs directly in front of the number.
  const number = typed.replace(/^[^\d(]+/, '').trim();
  const digits = (/^[\d\s\p{Z}\p{Pd}().]+/u.exec(number)?.[0] ?? '').replace(/\D/g, '');
  if (/^91[1-9]\d{9}$/.test(digits)) return `${codeOf(HOME)} ${number.replace(/^\D*9\D*1\D*/, '')}`;
  return /^[1-9]\d{9}$/.test(digits) && !/^1(800|860|600)/.test(digits) ? `${codeOf(HOME)} ${number}` : typed.trim();
}

/** "10", "9 or 10", "6 to 10" */
export function digitsOf(country: Country): string {
  const lengths = ROWS[country][2];
  return lengths.length > 2 ? `${lengths[0]} to ${lengths.at(-1)}` : lengths.join(' or ');
}

/** What is wrong with a number, or null. */
export function phoneProblem(text: string): string | null {
  if (parsePhone(text)) return null;
  const country = readCode(text)?.country ?? HOME;
  return country === HOME ? 'Enter a 10-digit mobile number, or choose another country.' : `Enter a mobile number with ${digitsOf(country)} digits.`;
}

/** Splits a value for a field that shows the country on its own. `picked` stays while the text does not say otherwise. */
export function splitPhone(value: string, picked: Country = HOME): { country: Country; text: string } {
  const own = codeOf(picked);
  // A shared code, such as +1, keeps the country that was chosen.
  if (value.startsWith(`${own} `)) return { country: picked, text: value.slice(own.length + 1) };
  const named = readCode(value);
  if (named) return { country: codeOf(named.country) === own ? picked : named.country, text: named.rest };
  return { country: value.trim() && !/^\s*(\+|00)/.test(value) ? HOME : picked, text: value };
}

/** The value for a country and the number typed next to it. */
export const joinPhone = (country: Country, text: string) => (country === HOME || !text.trim() ? text : `${codeOf(country)} ${text}`);

let names: Record<Country, string> | null = null;
/** English names; the browser knows them. */
export function countryName(country: Country): string {
  if (!names) {
    const known = new Intl.DisplayNames('en', { type: 'region', fallback: 'code' });
    names = Object.fromEntries(COUNTRIES.map((one) => [one, known.of(one) ?? one])) as Record<Country, string>;
  }
  return names[country];
}

/** Other words people search for. */
const ALSO: Partial<Record<Country, string>> = { IN: 'bharat', US: 'usa america', GB: 'uk britain england scotland wales', AE: 'uae dubai abu dhabi', KR: 'korea', CZ: 'czech republic', CI: 'ivory coast', SA: 'ksa', NL: 'holland', MM: 'burma', CD: 'drc', LK: 'ceylon', TR: 'turkey', SZ: 'swaziland', CV: 'cape verde', TL: 'east timor' };

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** India first, then by name. `query` is part of a name, a code such as "44" or "+44", or two letters such as "ae". */
export function findCountries(query: string): Country[] {
  const sorted = [...COUNTRIES].sort((a, b) => Number(b === HOME) - Number(a === HOME) || countryName(a).localeCompare(countryName(b), 'en'));
  const wanted = plain(query).trim();
  const digits = wanted.replace(/[\s+]/g, '').replace(/^00/, '');
  if (!wanted) return sorted;
  if (/^\d+$/.test(digits)) {
    // "44": the United Kingdom, then the islands with the same code, then longer codes.
    const rank = (one: Country) => (ROWS[one][0] !== digits ? 2 : ROWS[one][3] ? 1 : 0);
    return sorted.filter((one) => ROWS[one][0].startsWith(digits)).sort((a, b) => rank(a) - rank(b));
  }
  // Names that begin with the words come first, then the short form, then anything that holds them.
  const rank = (one: Country) => {
    const name = plain(countryName(one));
    const also = ` ${ALSO[one] ?? ''}`;
    if (one.toLowerCase() === wanted || also.split(' ').includes(wanted)) return 0;
    return name.startsWith(wanted) ? 1 : ` ${name}${also}`.includes(` ${wanted}`) ? 2 : name.includes(wanted) ? 3 : 4;
  };
  return sorted.map((one) => ({ one, at: rank(one) })).filter(({ at }) => at < 4).sort((a, b) => a.at - b.at).map(({ one }) => one);
}
