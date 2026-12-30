import 'server-only';
import { headers } from 'next/headers';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { after } from 'next/server';
import { API_URL, apiHeaders, IS_BUILT_ALONE } from './api-origin';
import { apiGetOr } from './api-server';

/** Scripts, monitoring and the shop's own site check. Search engines and people count. */
const SCRIPTS = /^$|curl|wget|python|scrapy|libwww|httpclient|okhttp|java\/|go-http|axios|node|headless|GimtSeoAudit/i;
const REPORT_TIMEOUT_MS = 5_000;

/** Call instead of notFound(): follows an admin redirect for this path, else shows the 404 page. */
export async function notFoundOrRedirect(path: string): Promise<never> {
  // Asking about redirects would make this page one that is drawn anew for every visitor.
  if (IS_BUILT_ALONE) notFound();
  const hit = await apiGetOr<{ to: string; code: number } | null>('/seo/redirect', null, { query: { path }, revalidate: 0 });
  if (!hit || hit.to === path) {
    await reportMiss(path);
    notFound();
  }
  if (hit.code === 301 || hit.code === 308) permanentRedirect(hit.to);
  redirect(hit.to);
}

/** Tells the API after the answer has been sent, so the page does not wait. The visitor's address only limits how often one can report. */
async function reportMiss(path: string) {
  const request = await headers();
  if (SCRIPTS.test(request.get('user-agent') ?? '') || request.has('next-router-prefetch')) return;
  const referrer = request.get('referer');
  const visitor = request.get('x-forwarded-for');
  after(() =>
    fetch(`${API_URL}/seo/misses`, {
      method: 'POST',
      headers: { ...apiHeaders(visitor), 'Content-Type': 'application/json', 'X-Gimt-Client': 'web' },
      body: JSON.stringify({ path, referrer }),
      signal: AbortSignal.timeout(REPORT_TIMEOUT_MS),
    }).catch(() => console.error('A missing page could not be reported to the API')),
  );
}
