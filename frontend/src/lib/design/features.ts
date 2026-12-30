import type { FeatureKey, SiteFeatures } from '@/types/appearance';
import type { Device, DeviceSet } from '@/types/design';
import { fits } from './devices';

/** Address (and everything below it) => the switch it belongs to. Mirrors "paths" in backend/config/features.php. */
const PATHS: Record<string, FeatureKey> = {
  '/cart': 'buying',
  '/checkout': 'buying',
  '/search': 'search',
  '/offers': 'offers',
  '/ebooks': 'ebooks',
  '/exams': 'exams',
  '/exam': 'exams',
  '/class': 'classes',
  '/course': 'courses',
  '/brands': 'brands',
  '/brand': 'brands',
  '/author': 'authors',
  '/collections': 'collections',
  '/collection': 'collections',
  '/blog': 'blog',
  '/help': 'help',
  '/bulk-order': 'bulk_orders',
  '/become-a-vendor': 'vendor_applications',
  '/track-order': 'order_tracking',
  '/register': 'registration',
  '/wishlist': 'wishlist',
  '/account/reviews': 'reviews',
};

/** Where visitors can use a function: on these devices, or null for nowhere. */
export const whereOn = (features: SiteFeatures, key: FeatureKey): DeviceSet | null => {
  const value = features[key];
  return value === undefined ? 'all' : value || null;
};

/** Can visitors use it, on this device or (without one) on any? */
export const isOn = (features: SiteFeatures, key: FeatureKey, device?: Device) => {
  const devices = whereOn(features, key);
  return devices !== null && (!device || fits(devices, device));
};

/** Does an address of the shop still lead somewhere? Links to functions that are off are left out everywhere. */
export function pathIsOn(features: SiteFeatures, href: string) {
  const path = href.replace(/[?#].*$/, '').replace(/\/+$/, '');
  const isBelow = (start: string) => path === start || path.startsWith(`${start}/`);
  const key = Object.keys(PATHS).find(isBelow);
  return key ? isOn(features, PATHS[key] ?? '') : !Object.keys(features).some((hidden) => hidden.startsWith('/') && isBelow(hidden));
}
