import 'server-only';
import { cache } from 'react';
import type { ApiErrorBody, ApiOk } from '@/types/api';
import { API_URL, apiHeaders, IS_BUILT_ALONE } from './api-origin';
import { toQuery, type Query } from './query';

const TIMEOUT_MS = 10_000;
/**
 * How long an expired copy may still be shown while the next one is fetched, as in the API's Cache-Control. Next knows no
 * limit: the first visitor after a quiet day would see yesterday's prices, and since it never stores a 404, a page that is
 * gone would stay.
 */
const STALE_MS = 300_000;
/** Finds a stored copy however old it is. It has to be asked for in the same words as before, or Next looks in another place. */
const ANY_AGE = 31_536_000;

export class ApiServerError extends Error {
  constructor(
    readonly path: string,
    readonly status: number,
    readonly code: string,
    message: string,
    options?: ErrorOptions,
  ) {
    super(`${path}: ${status || 'network'} ${code}: ${message}`, options);
    this.name = 'ApiServerError';
  }
}

export interface ServerFetchOptions {
  query?: Query;
  /** Seconds the response is cached for, see STALE_MS for what follows. 0 = never cached. Default 60. */
  revalidate?: number;
  tags?: string[];
  /** The visitor's address (X-Forwarded-For), for what the API counts per visitor. Only with revalidate 0. */
  visitor?: string;
}

async function request(path: string, caching: RequestInit, visitor?: string): Promise<Response> {
  try {
    return await fetch(API_URL + path, { headers: apiHeaders(visitor), signal: AbortSignal.timeout(TIMEOUT_MS), ...caching });
  } catch (cause) {
    throw new ApiServerError(path, 0, 'unreachable', 'The API did not answer', { cause });
  }
}

async function cached(path: string, revalidate: number, tags: string[]): Promise<Response> {
  const copy = await request(path, { next: { revalidate, tags } }).catch(() => null);
  // A page that is being rebuilt waits for a fresh answer. While the API is down, it is built from the old copy: otherwise the
  // built-in design would take the place of the shop's own one until the next rebuild.
  if (!copy || copy.status >= 500) return request(path, { next: { revalidate: ANY_AGE, tags } });
  const age = Date.now() - Date.parse(copy.headers.get('date') ?? '');
  if (!(age > revalidate * 1000 + STALE_MS)) return copy;
  // While the API is down, an old copy is better than none.
  const fresh = await request(path, { cache: 'no-store' }).catch(() => copy);
  return fresh.status < 500 ? fresh : copy;
}

// React's cache() compares arguments by identity, hence the primitives: metadata and page share one call.
const load = cache(async (path: string, revalidate: number, tags: string, visitor?: string): Promise<unknown> => {
  const answer = revalidate > 0 ? cached(path, revalidate, tags ? tags.split(' ') : []) : request(path, { cache: 'no-store' }, visitor);
  const res = await (IS_BUILT_ALONE ? answer.catch(() => null) : answer);
  if (!res || res.status === 404) return null;
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok || !body) {
    const error = (body as ApiErrorBody | null)?.error;
    throw new ApiServerError(path, res.status, error?.code ?? 'bad_response', error?.message ?? 'Unexpected response');
  }
  return body;
});

/** Data and meta, or null on 404. Throws ApiServerError for anything else. */
export async function apiGetWithMeta<T, M>(path: string, options: ServerFetchOptions = {}): Promise<ApiOk<T, M> | null> {
  const { query, revalidate = 60, tags = [], visitor } = options;
  return (await load(path + toQuery(query), revalidate, tags.join(' '), visitor)) as ApiOk<T, M> | null;
}

/** Data, or null on 404. Throws ApiServerError for anything else. */
export async function apiGet<T>(path: string, options?: ServerFetchOptions): Promise<T | null> {
  return (await apiGetWithMeta<T, unknown>(path, options))?.data ?? null;
}

/** For optional blocks (related products, suggestions): never throws, logs and returns the fallback. */
export async function apiGetOr<T>(path: string, fallback: T, options?: ServerFetchOptions): Promise<T> {
  try {
    return (await apiGet<T>(path, options)) ?? fallback;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return fallback;
  }
}
