import { API_URL, apiHeaders } from './api-origin';

const TIMEOUT_MS = 10_000;

/** Cookie with a pass to look at the closed shop. */
export const LOOK_COOKIE = 'gimt_look';
export const endOfPass = (pass: string) => Number(pass.split('.', 1)[0]) * 1000;

/**
 * What a member of staff brings from POST /admin/shop-pass: the panel's own cookie never leaves the API.
 * 200 for a good pass, otherwise the status to answer with.
 */
export async function checkPass(pass: unknown): Promise<200 | 403 | 503> {
  const answer = await fetch(`${API_URL}/shop-pass`, {
    method: 'POST',
    headers: { ...apiHeaders(), 'Content-Type': 'application/json', 'X-GIMT-Client': 'web' },
    body: JSON.stringify({ pass }),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  return !answer ? 503 : answer.ok ? 200 : 403;
}
