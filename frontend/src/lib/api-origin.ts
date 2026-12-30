/** Where the server of the shop finds the PHP API. Browsers do not know this address: they ask /api/v1 of the shop. */
export const API_URL = `${process.env.API_ORIGIN ?? 'http://127.0.0.1:8095'}/api/v1`;
/** Shared with the API: it believes the visitor's address only from somebody who knows this. Not used while it is empty. */
const SECRET = process.env.PROXY_SECRET;
/**
 * True while tools/package-frontend.mjs builds: no API answers then, every page finds nothing and is thrown away, to be drawn on
 * the hosting at its first visit.
 */
export const IS_BUILT_ALONE = process.env.BUILD_WITHOUT_API === '1';

/** For every request the server itself makes. `visitor`: the address of the person it is made for. */
export const apiHeaders = (visitor?: string | null): Record<string, string> => ({
  Accept: 'application/json',
  ...(SECRET && { 'X-Gimt-Proxy': SECRET }),
  ...(visitor && { 'X-Forwarded-For': visitor }),
});
