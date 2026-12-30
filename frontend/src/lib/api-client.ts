import type { ApiErrorBody, ApiOk } from '@/types/api';
import { toQuery, type Query } from './query';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Field name → message, for 422 responses. */
    readonly fields: Record<string, string> = {},
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const UNAUTHENTICATED_EVENT = 'gimt:unauthenticated';

/**
 * Does the page show somebody as signed in? Kept by the auth provider. Requests carry it, so that the API answers 401
 * when the session is over, instead of treating the visitor as a guest with an empty cart.
 */
export const session = { signedIn: false };

/** The session was over. The auth provider has already told the visitor. */
export const isSignedOut = (error: unknown) => error instanceof ApiError && error.status === 401;

export interface RequestOptions {
  query?: Query;
  signal?: AbortSignal;
  /** The page asks by itself, nobody clicked: does not count as activity in the admin panel. */
  quiet?: boolean;
  /** For DELETE only, such as the own password as a confirmation. */
  body?: unknown;
}

async function send<T, M>(method: string, path: string, body: unknown, { query, signal, quiet }: RequestOptions = {}): Promise<ApiOk<T, M>> {
  const isForm = body instanceof FormData;
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}${toQuery(query)}`, {
      method,
      signal,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        'X-GIMT-Client': 'web',
        ...(session.signedIn && { 'X-GIMT-Signed-In': '1' }),
        ...(quiet && { 'X-GIMT-Quiet': '1' }),
        ...(body !== undefined && !isForm && { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, 'network', 'We could not reach the store. Please check your connection and try again.');
  }
  const json: unknown = await res.json().catch(() => null);
  if (res.ok && json) return json as ApiOk<T, M>;

  const error = (json as ApiErrorBody | null)?.error;
  if (res.status === 401 && !path.startsWith('/admin')) window.dispatchEvent(new Event(UNAUTHENTICATED_EVENT));
  throw new ApiError(
    res.status,
    error?.code ?? 'server_error',
    error?.message ?? 'Something went wrong on our side. Please try again in a moment.',
    error?.fields,
    Number(res.headers.get('Retry-After')) || null,
  );
}

const data = async <T>(request: Promise<ApiOk<T, unknown>>) => (await request).data;

/** Browser client. Paths are relative to /api/v1. Rejects with ApiError. */
export const api = {
  get: <T>(path: string, options?: RequestOptions) => data(send<T, unknown>('GET', path, undefined, options)),
  getWithMeta: <T, M>(path: string, options?: RequestOptions) => send<T, M>('GET', path, undefined, options),
  /** `body` may be a FormData for uploads. */
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => data(send<T, unknown>('POST', path, body, options)),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) => data(send<T, unknown>('PUT', path, body, options)),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) => data(send<T, unknown>('PATCH', path, body, options)),
  delete: <T>(path: string, options?: RequestOptions) => data(send<T, unknown>('DELETE', path, options?.body, options)),
};

export const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

export const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
