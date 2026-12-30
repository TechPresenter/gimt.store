import { api } from '@/lib/api-client';

/** Fired in the admin panel after something that visitors see was saved. */
export const SHOP_CHANGED_EVENT = 'gimt:shop-changed';
const PATIENCE_MS = 20_000;

/** Makes a change visible in the shop now instead of within a few minutes. False when only the waiting time is left. */
export async function refreshShop(): Promise<boolean> {
  window.dispatchEvent(new Event(SHOP_CHANGED_EVENT));
  try {
    const { pass } = await api.post<{ pass: string }>('/admin/shop-pass');
    const res = await fetch('/admin/design/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pass }),
      // The request goes on when the page is left right after saving.
      keepalive: true,
      signal: AbortSignal.timeout(PATIENCE_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}
