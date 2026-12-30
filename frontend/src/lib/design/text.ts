import type { SiteSettings } from '@/types/api';
import type { DesignToken } from '@/types/design';
import { inr } from '@/lib/format';
import { phoneHref, routes, whatsappHref } from '@/lib/urls';

export type Tokens = Record<DesignToken, string>;

/** Values for the words in braces that texts and links of the design document may hold. */
export const designTokens = (s: SiteSettings): Tokens => ({
  store_name: s.store_name,
  legal_line: s.legal_line,
  support_phone: s.support_phone,
  support_email: s.support_email,
  support_hours: s.support_hours,
  free_shipping_above: inr(s.free_shipping_above),
  year: String(new Date().getFullYear()),
  app_url: s.apps.google_play || s.apps.app_store || '#get-app',
  whatsapp_url: s.whatsapp ? whatsappHref(s.whatsapp) : routes.contact,
});

/** Unknown words in braces stay as they are. */
export const fillTokens = (text: string, tokens: Partial<Record<string, string>>) => text.replace(/\{(\w+)\}/g, (match, name: string) => tokens[name] ?? match);

function fillLink(url: string, tokens: Tokens): string {
  const filled = fillTokens(url, tokens);
  return filled.startsWith('tel:') ? phoneHref(filled) : filled;
}

/** The same part of the document with the words in braces of every link filled in. */
export function fillLinks<T>(value: T, tokens: Tokens): T {
  if (Array.isArray(value)) return value.map((item: unknown) => fillLinks(item, tokens)) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === 'url' && typeof item === 'string' ? fillLink(item, tokens) : fillLinks<unknown>(item, tokens)])) as T;
}
