import type { Goal } from './index';

export const BUTTON = 'button,summary,[role=button],[role=tab],[role=menuitem],[role=option]';
/** Marks for Microsoft Clarity what is personal. The shop's own counter leaves the same parts out. */
const MASK = '[data-clarity-mask]';

/** Phone and order numbers must not get in: no 5 digits in a row, no 8 with gaps. "2025-26" may stay. */
const cleaned = (text: string) => text.replace(/\d(?:[\s-]?\d){7,}|\d{5,}/g, '…').replace(/\(\d+\+?\)|\s+/g, ' ').trim();

/** Words in reading order. Hidden decoration and a mere number inside, such as that of products in the cart, say nothing. */
function textOf(node: Node): string {
  if (!(node instanceof Element)) return node.nodeValue ?? '';
  if (node.ariaHidden === 'true') return '';
  const text = [...node.childNodes].map(textOf).join('');
  return /^\s*\d+\+?\s*$/.test(text) ? '' : ` ${text} `;
}

/** What was clicked, in words; null when it must not be told. */
export function nameOf(element: Element, isPrivatePage: boolean): string | null {
  const isButton = element.matches(BUTTON);
  const masked = element.closest(MASK);
  if (!isButton && (isPrivatePage || masked)) return null;
  const kind = isButton ? 'button' : element.matches('a') ? 'link' : element.matches('img,svg') ? 'picture' : 'area';
  if (masked === element || element.querySelector(MASK)) return kind;
  const picture = element.matches('img') ? element : element.querySelector('img');
  const texts = [textOf(element), element.ariaLabel, element.getAttribute('title'), picture?.getAttribute('alt')].map((text) => cleaned(text ?? ''));
  const name = texts.find((text) => /\p{L}/u.test(text)) ?? texts.find(Boolean) ?? kind;
  // On the pages of an order its number is on many buttons: "Copy GIMT1001".
  return [...(isPrivatePage ? name.replace(/\S*\d{3}\S*/g, '') : name)].slice(0, 60).join('').trim() || kind;
}

/** The goal that a click on a link reaches by itself. */
export function goalOf({ protocol, hostname, pathname, search, download }: HTMLAnchorElement): Goal | null {
  const host = hostname.replace(/^www\./, '');
  if (protocol === 'tel:') return { name: 'phone_click' };
  // Without an address or a number it is a page that is passed on to friends.
  if (protocol === 'mailto:') return pathname ? { name: 'email_click' } : null;
  if (/^(wa\.me|(\w+\.)?whatsapp\.com)$/.test(host) && !(/^\/(send\/?)?$/.test(pathname) && !search.includes('phone='))) return { name: 'whatsapp_click' };
  const sample = /\/products\/([^/]+)\/sample$/.exec(pathname)?.[1];
  if (sample) return { name: 'download', label: `${sample} (sample)` };
  if (download || /\.(pdf|epub|zip|docx?|xlsx?|pptx?|csv|mp3|mp4)$/i.test(pathname)) return { name: 'download', label: cleaned(download || pathname.replace(/.*\//, '')) };
  return /^http/.test(protocol) && host !== location.hostname.replace(/^www\./, '') ? { name: 'outbound', label: host } : null;
}

/** Search words without a mobile number that somebody typed into the wrong field. An ISBN may stay. */
export const searchWords = (term: string) => term.replace(/\+?\b(?:91|0)?[\s-]?[6-9]\d{4}[\s-]?\d{5}\b/g, '…').slice(0, 100);
