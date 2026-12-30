import { routes } from '@/lib/urls';
import type { Directory, Place, PlaceKind } from './directory';

/** Pages every shop has, whatever is in the catalogue. */
export const FIXED: [path: string, name: string][] = [
  [routes.home, 'Homepage'], [routes.shop, 'All products'], [routes.categories, 'All categories'], [routes.ebooks, 'E-books'], [routes.exams, 'All exams'], [routes.collections, 'All collections'],
  [routes.brands, 'Brands and publishers'], [routes.offers, 'Offers'], [routes.bulkOrder(), 'Bulk order for schools'], [routes.blog, 'Blog'], [routes.help, 'Help'], [routes.contact, 'Contact'],
  [routes.vendor, 'Become a vendor'], [routes.trackOrder, 'Track an order'], [routes.cart, 'Cart'], [routes.wishlist, 'Wishlist'], [routes.account, 'My account'], [routes.orders, 'My orders'], [routes.library, 'My e-books'],
];

/** Addresses that always use the values from Settings. */
export const ACTIONS: [url: string, name: string, note: string][] = [
  ['{whatsapp_url}', 'WhatsApp chat', 'Opens a chat with your shop'],
  ['tel:{support_phone}', 'Call the shop', 'Your phone number from Settings'],
  ['mailto:{support_email}', 'Write an e-mail', 'Your e-mail address from Settings'],
  ['{app_url}', 'App in the store', 'Your app from Settings'],
];

export const KIND_NAMES: Record<PlaceKind, string> = {
  page: 'Pages', category: 'Categories', collection: 'Collections', exam: 'Exams', class: 'Classes', course: 'Courses', brand: 'Brands and publishers', author: 'Authors', post: 'Blog articles', product: 'Products',
};

/** The same forms the server accepts. */
const ALLOWED = [
  /^\/(?![/\\])[^\s<>"\\]*$/,
  /^#[a-z][\w-]*$/i,
  /^https:\/\/(?![^/?#]*@)[^\s<>"\\/?#]+\.[^\s<>"\\]+$/iu,
  /^mailto:(\{support_email\}|[^\s<>"\\@?]+@[^\s<>"\\@?]+)(\?[^\s<>"\\]*)?$/iu,
  /^tel:(\{support_phone\}|\+?[\d() -]{3,20})$/,
  /^\{(app_url|whatsapp_url)\}$/,
];
const isLink = (url: string) => ALLOWED.some((form) => form.test(url));

/** Turns what somebody typed or pasted into an address: "example.com", an e-mail address and a phone number are understood too. */
export function readLink(text: string): string | null {
  const typed = text.trim();
  if (!typed) return null;
  const own = typeof location === 'undefined' ? '' : location.origin;
  const candidates = [
    own && typed.startsWith(`${own}/`) ? typed.slice(own.length) : typed,
    typed.replace(/^http:/i, 'https:'),
    /^[^\s@/]+@[^\s@]+\.[^\s@]+$/.test(typed) ? `mailto:${typed}` : '',
    /^\+?[\d() -]{8,20}$/.test(typed) ? `tel:${typed}` : '',
    /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(typed) ? `https://${typed}` : '',
  ];
  return candidates.find((url) => url && isLink(url)) ?? null;
}

export interface LinkInfo {
  title: string;
  /** What kind of target it is, for the icon. */
  kind: PlaceKind | 'fixed' | 'action' | 'popup' | 'landing' | 'web' | 'mail' | 'phone' | 'unknown';
}

/** Says in words where a link leads. `unknown`: an address of the shop that no page answers to. */
export function describeLink(url: string, { places, state }: Directory, pages: { slug: string; title: string }[], popups: { name: string; selector: string }[]): LinkInfo {
  const action = ACTIONS.find(([address]) => address === url);
  if (action) return { title: action[1], kind: 'action' };
  if (url.startsWith('https://')) return { title: url.slice(8).split('/')[0] ?? url, kind: 'web' };
  if (url.startsWith('mailto:')) return { title: url.slice(7), kind: 'mail' };
  if (url.startsWith('tel:')) return { title: url.slice(4), kind: 'phone' };
  if (url.startsWith('#')) {
    const popup = popups.find((entry) => entry.selector === url);
    return popup ? { title: `Popup: ${popup.name}`, kind: 'popup' } : { title: `Place on the page: ${url}`, kind: 'fixed' };
  }
  const path = url.split(/[?#]/)[0]?.replace(/(.)\/$/, '$1') ?? url;
  const fixed = FIXED.find(([address]) => address === path);
  if (fixed) return { title: fixed[1], kind: 'fixed' };
  const landing = pages.find((page) => `/p/${page.slug}` === path);
  if (landing) return { title: landing.title, kind: 'landing' };
  const place = places.find((entry) => entry.path === path);
  if (place) return { title: place.name, kind: place.kind };
  return { title: path, kind: state === 'ready' && !/^\/(search|policies|media|images)\b/.test(path) ? 'unknown' : 'fixed' };
}

export const placeNote = (place: Place) => (place.parent ? `${place.parent} › ${place.name}` : place.path);
