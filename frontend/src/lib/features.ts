import type { FeatureKey, SiteFeatures } from '@/types/appearance';
import { DEVICE_CLASS } from './design/devices';
import { isOn, pathIsOn, whereOn } from './design/features';

/** What a component needs to know about a function: whether to draw it at all, and the class that hides it on the other devices. */
export interface Gate {
  isOn: boolean;
  only: string | null;
}
export function gateOf(features: SiteFeatures, key: FeatureKey): Gate {
  const devices = whereOn(features, key);
  return { isOn: devices !== null, only: devices && DEVICE_CLASS[devices] };
}

const isDead = (value: unknown, features: SiteFeatures): value is { url: string } =>
  value !== null && typeof value === 'object' && 'url' in value && typeof value.url === 'string' && (value.url === '{app_url}' ? !isOn(features, 'app_links') : !pathIsOn(features, value.url));

/** Lists whose entries say nothing without their page: a banner goes with its button, a word of the top bar with its address. */
const GOES_WITH: Record<string, (item: { cta?: unknown }) => unknown> = { banners: ({ cta }) => cta, slides: ({ cta }) => cta, topbar: (item) => item };

/**
 * The design without links to functions that are switched off. What has a label is a link, such as a button, a tile or a menu
 * entry, and goes, as do the entries of GOES_WITH and coupon codes; a promise or a picture only loses its address.
 */
export function liveLinks<T>(value: T, features: SiteFeatures): T {
  if (!Object.values(features).includes(false)) return value;
  const walk = (part: unknown, name = ''): unknown => {
    if (Array.isArray(part)) {
      const linkOf = GOES_WITH[name];
      const live = linkOf ? part.filter((item) => !isDead(linkOf(item), features)) : part;
      return live.map((item) => walk(item)).filter((item, i) => item !== null || live[i] === null);
    }
    if (part === null || typeof part !== 'object') return part;
    if (isDead(part, features) && 'label' in part) return null;
    const copy = Object.fromEntries(Object.entries(part).map(([key, item]) => [key, key === 'coupon_code' && !isOn(features, 'coupons') ? null : walk(item, key === 'items' ? name : key)]));
    return isDead(part, features) ? { ...copy, url: null } : copy;
  };
  return walk(value) as T;
}

const LINK = /<a\s[^>]*?href="([^"]*)"[^>]*>(.*?)<\/a>/gis;
/** Without such links inside a formatted text: their words stay. */
export const liveHtml = (html: string, features: SiteFeatures): string =>
  Object.values(features).includes(false) ? html.replace(LINK, (link, href: string, words: string) => (pathIsOn(features, href) ? link : words)) : html;
