import { ApiError } from '@/lib/api-client';

/** Runs a request whose errors name a field alone ("accent") and puts the place of the form before it ("look.accent"). */
export async function prefixed<T>(path: string, request: Promise<T>): Promise<T> {
  try {
    return await request;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    throw new ApiError(error.status, error.code, error.message, Object.fromEntries(Object.entries(error.fields).map(([key, message]) => [`${path}.${key}`, message])), error.retryAfter);
  }
}
