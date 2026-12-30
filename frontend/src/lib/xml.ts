import { ApiServerError } from './api-server';

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

export const escapeXml = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

/** 404 when `build` gives null, 503 while the API is down: crawlers then keep the copy they have and come back. */
export async function xmlResponse(build: () => Promise<string | null>, type = 'application/xml'): Promise<Response> {
  try {
    const body = await build();
    if (body === null) return new Response('Not found', { status: 404 });
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}`, {
      headers: { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'public, max-age=600, stale-while-revalidate=3600' },
    });
  } catch (error) {
    if (!(error instanceof ApiServerError)) throw error;
    console.error(error.message);
    return new Response('Temporarily unavailable', { status: 503, headers: { 'Retry-After': '300' } });
  }
}
