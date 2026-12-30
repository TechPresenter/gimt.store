import type { SiteBootstrap } from '@/types/api';
import { API_URL, apiHeaders } from './api-origin';
import type { ActiveScript } from './custom-scripts';
import { checkPass, endOfPass } from './shop-pass';

/**
 * What the proxy knows about the shop. It runs before every page and has no cache of its own, so the answer is kept here:
 * renewed in the background after some seconds, and waited for when it is old. While the API is down the last one stays.
 */
const FRESH_MS = 10_000;
const OLD_MS = 60_000;
const TIMEOUT_MS = 3_000;
const PASSES_KEPT = 200;

interface Shop {
  isClosed: boolean;
  scripts: Pick<ActiveScript, 'show_on' | 'hide_on' | 'hosts'>[];
}
interface Memory {
  shop: Shop;
  at: number;
  asking: Promise<void> | null;
  /** Passes that were good. */
  passes: Set<string>;
}
// The proxy and the route that announces changes are bundled apart; this is how they share it.
const memory = ((globalThis as { gimtShopDoor?: Memory }).gimtShopDoor ??= { shop: { isClosed: false, scripts: [] }, at: 0, asking: null, passes: new Set() });

async function read<T>(path: string): Promise<T> {
  const answer = await fetch(API_URL + path, { headers: apiHeaders(), cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
  return ((await answer.json()) as { data: T }).data;
}
async function ask() {
  try {
    const [site, scripts] = await Promise.all([read<SiteBootstrap>('/site'), read<ActiveScript[]>('/scripts')]);
    memory.shop = { isClosed: site.maintenance !== null, scripts };
  } catch (error) {
    console.error('Proxy:', error instanceof Error ? error.message : error);
  }
  memory.at = Date.now();
}

export async function knownShop(): Promise<Shop> {
  const age = Date.now() - memory.at;
  if (age > FRESH_MS) {
    memory.asking ??= ask().finally(() => (memory.asking = null));
    if (age > OLD_MS) await memory.asking;
  }
  return memory.shop;
}
/** After a change in the panel: the next visitor waits for the new answer. */
export const forgetShop = () => {
  memory.at = 0;
};

/** Whether this visitor belongs to the team and may look at the closed shop. */
export async function mayLook(pass: string | undefined): Promise<boolean> {
  if (!pass || !(endOfPass(pass) > Date.now())) return false;
  if (memory.passes.has(pass)) return true;
  if ((await checkPass(pass)) !== 200) return false;
  if (memory.passes.size >= PASSES_KEPT) memory.passes.clear();
  memory.passes.add(pass);
  return true;
}
