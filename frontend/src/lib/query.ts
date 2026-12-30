export type QueryValue = string | number | boolean | null | undefined;
export type Query = Record<string, QueryValue>;

/** Drops empty values; returns "" or "?a=1&b=2". */
export function toQuery(query: Query = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '' && value !== false) params.set(key, value === true ? '1' : String(value));
  }
  const text = params.toString();
  return text && `?${text}`;
}
