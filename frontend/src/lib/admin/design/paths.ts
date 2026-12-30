/** Values inside the design document by dotted path, e.g. "home.sections.3.settings.slides.0.title". */

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object';

export const joinPath = (...parts: (string | number | null | undefined)[]) => parts.filter((part) => part !== '' && part !== null && part !== undefined).join('.');

export function getPath(value: unknown, path: string): unknown {
  let at = value;
  for (const key of path ? path.split('.') : []) at = isObject(at) ? at[key] : undefined;
  return at;
}

/** A copy with one value replaced. Everything beside the path keeps its identity, so only what changed renders again. */
export function setPath<T>(value: T, path: string, next: unknown): T {
  if (!path) return next as T;
  const [key = '', ...rest] = path.split('.');
  const child = setPath(isObject(value) ? value[key] : undefined, rest.join('.'), next);
  if (Array.isArray(value)) return value.with(Number(key), child) as T;
  return { ...value, [key]: child };
}

/** Same content, whatever the order of the keys. */
export function isSame(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => key in b && isSame(a[key], b[key]));
}
