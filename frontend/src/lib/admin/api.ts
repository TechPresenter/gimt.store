import { api, ApiError, type RequestOptions } from '@/lib/api-client';
import { toQuery, type Query } from '@/lib/query';
import type { ApiErrorBody, ApiOk, PageMeta } from '@/types/api';
import { refreshShop } from './refresh-shop';

const BASE = '/admin';
export const ADMIN_EXPIRED_EVENT = 'gimt:admin-expired';
export const ADMIN_SETUP_EVENT = 'gimt:admin-setup';

/** The session listens: it sends staff to the login page, or to the setup that has to be done before anything else works. */
export function reportRefusal(error: unknown): void {
  if (!(error instanceof ApiError)) return;
  if (error.status === 401) window.dispatchEvent(new Event(ADMIN_EXPIRED_EVENT));
  if (error.status === 403 && error.code === 'setup_required') window.dispatchEvent(new Event(ADMIN_SETUP_EVENT));
}

async function guarded<T>(request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    reportRefusal(error);
    throw error;
  }
}

/** What visitors see is cached for some minutes; a change of these records shows at once. The design refreshes the shop itself when it is published. */
const SEEN_BY_VISITORS = /^\/(products|ebooks|authors|brands|categories|collections|terms|coupons|deals|reviews|inventory|media|cms|settings$|analytics\/settings$|shipping\/(methods|pincodes)|seo\/(records?|patterns|overrides|redirects|structured|robots|llms|images)(\/\d+)?$)/;
let refresh: ReturnType<typeof setTimeout> | undefined;

/** A request that changes something. Several in a row refresh the shop once. */
async function change<T>(path: string, request: Promise<T>): Promise<T> {
  const result = await guarded(request);
  if (SEEN_BY_VISITORS.test(path)) {
    clearTimeout(refresh);
    refresh = setTimeout(() => void refreshShop(), 500);
  }
  return result;
}

function toError(status: number, text: string): ApiError {
  let body: ApiErrorBody['error'] | undefined;
  try {
    body = (JSON.parse(text) as ApiErrorBody).error;
  } catch {
    // Not JSON: a proxy or server error page.
  }
  if (!status) return new ApiError(0, 'network', 'We could not reach the server. Please check your connection and try again.');
  return new ApiError(status, body?.code ?? 'server_error', body?.message ?? 'Something went wrong on the server. Please try again in a moment.', body?.fields);
}

/** XMLHttpRequest because fetch cannot report upload progress, which matters for large e-books. */
function sendForm<T>(path: string, form: FormData, onProgress?: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/v1${BASE}${path}`);
    xhr.setRequestHeader('X-GIMT-Client', 'web');
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => reject(toError(0, ''));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve((JSON.parse(xhr.responseText) as ApiOk<T>).data) : reject(toError(xhr.status, xhr.responseText)));
    xhr.send(form);
  });
}

export function saveBlob(blob: Blob, filename: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

async function download(path: string, filename: string, query?: Query): Promise<void> {
  const res = await fetch(`/api/v1${BASE}${path}${toQuery(query)}`, { credentials: 'same-origin' }).catch(() => null);
  if (!res?.ok) throw toError(res?.status ?? 0, (await res?.text()) ?? '');
  saveBlob(await res.blob(), filename);
}

/**
 * Paths are relative to /api/v1/admin. Everything rejects with ApiError; an ended session leads to the login page.
 * What a timer asks for gets { quiet: true }, so that the session of somebody who has left still ends.
 */
export const adminApi = {
  get: <T>(path: string, options?: RequestOptions) => guarded(api.get<T>(BASE + path, options)),
  /** `{ data, meta }`; the meta of a list is PageMeta plus extras such as status_counts. */
  list: <T, M = unknown>(path: string, options?: RequestOptions) => guarded(api.getWithMeta<T[], PageMeta & M>(BASE + path, options)),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) => change(path, api.post<T>(BASE + path, body, options)),
  put: <T>(path: string, body?: unknown) => change(path, api.put<T>(BASE + path, body)),
  patch: <T>(path: string, body?: unknown) => change(path, api.patch<T>(BASE + path, body)),
  del: <T = { ok: true }>(path: string, options?: RequestOptions) => change(path, api.delete<T>(BASE + path, options)),
  /** upload('/media', { file, folder: 'banners' }, setPercent) */
  upload<T>(path: string, fields: Record<string, File | string | number | boolean | null | undefined>, onProgress?: (percent: number) => void) {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) {
      if (value instanceof File) form.append(name, value);
      else if (value !== null && value !== undefined) form.append(name, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
    }
    return change(path, sendForm<T>(path, form, onProgress));
  },
  /** Saves a file answer, e.g. download('/reports/sales', 'sales.csv', { ...range, format: 'csv' }) */
  download: (path: string, filename: string, query?: Query) => guarded(download(path, filename, query)),
};
