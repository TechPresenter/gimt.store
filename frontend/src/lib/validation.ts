import { phoneProblem } from './phone';

/** Instant feedback only: the API repeats every check and its messages win. */
type Check = (value: string) => string | null;

/** "₹1,00,000", "Rs. 50000/-" → "100000", "50000" */
export const normalizeAmount = (value: string) => value.replace(/^\s*(₹|rs\b\.?|inr\b)|\/-\s*$|[,\s]/gi, '');

const optional = (check: Check): Check => (value) => (value.trim() ? check(value) : null);

export const isRequired = (label: string): Check => (value) => (value.trim() ? null : `Enter ${label}.`);

export const isEmail: Check = (value) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) && value.trim().length <= 190 ? null : 'Enter a valid e-mail address.';

export const isPhone: Check = phoneProblem;

export const isPincode: Check = (value) => (/^[1-9]\d{5}$/.test(value.trim()) ? null : 'Enter a 6-digit PIN code.');

/** Format plus the check character, so a mistyped GSTIN is caught before ordering. */
export const isGstin: Check = (value) => {
  const gstin = value.replace(/\s/g, '').toUpperCase();
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = alphabet.indexOf(gstin.charAt(i)) * ((i % 2) + 1);
    sum += Math.floor(product / 36) + (product % 36);
  }
  const ok = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin) && alphabet[(36 - (sum % 36)) % 36] === gstin[14];
  return ok ? null : 'Enter a valid 15-character GSTIN.';
};

export const isPassword: Check = (value) => (value.length >= 8 && value.length <= 128 ? null : 'Use 8 to 128 characters.');

export const optionalPhone = optional(isPhone);
export const optionalPincode = optional(isPincode);
export const optionalGstin = optional(isGstin);

/** validate(values, { email: isEmail }) → { email: "…" } with only the failing fields. */
export function validate<T extends object>(values: T, checks: Partial<Record<keyof T, Check>>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const key of Object.keys(checks) as (keyof T & string)[]) {
    const message = checks[key]?.(String(values[key] ?? ''));
    if (message) errors[key] = message;
  }
  return errors;
}
