import type { Device, DeviceSet } from '@/types/design';

/** The device of this window, with the borders of the design document. Only in the browser. */
export const deviceNow = (): Device => (matchMedia('(min-width: 1024px)').matches ? 'desktop' : matchMedia('(min-width: 768px)').matches ? 'tablet' : 'phone');

const BORDERS = ['(min-width: 768px)', '(min-width: 1024px)'];
/** Calls `fn` when the window becomes that of another device. */
export function onDevice(fn: () => void) {
  const borders = BORDERS.map((query) => matchMedia(query));
  borders.forEach((border) => border.addEventListener('change', fn));
  return () => borders.forEach((border) => border.removeEventListener('change', fn));
}

export const fits = (set: DeviceSet | 'none', device: Device) => set === 'all' || set.split('_').includes(device);

/** Class that hides an element on every other device, without waiting for a script. */
export const DEVICE_CLASS: Record<DeviceSet, string | null> = {
  all: null,
  desktop: 'max-lg:hidden',
  tablet: 'max-md:hidden lg:hidden',
  phone: 'md:hidden',
  desktop_tablet: 'max-md:hidden',
  desktop_phone: 'md:max-lg:hidden',
  tablet_phone: 'lg:hidden',
};
