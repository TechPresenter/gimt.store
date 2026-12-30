/** localStorage that survives private mode and broken values. */
export function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage is full or blocked; the value lives until the page closes.
  }
}

/** A stored id list shared by every component on the page and synced between tabs. Plug into useSyncExternalStore. */
export function createIdStore(key: string, max: number) {
  const EMPTY: readonly number[] = [];
  const listeners = new Set<() => void>();
  let ids: readonly number[] | null = null;

  const read = () => {
    const stored = readStored<unknown>(key, []);
    return Array.isArray(stored) ? stored.filter((id): id is number => Number.isInteger(id)).slice(0, max) : EMPTY;
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== key) return;
    ids = null;
    listeners.forEach((fn) => fn());
  };

  return {
    get: () => (ids ??= read()),
    getServer: () => EMPTY,
    set(next: readonly number[]) {
      ids = next.slice(0, max);
      writeStored(key, ids.length ? ids : null);
      listeners.forEach((fn) => fn());
    },
    subscribe(fn: () => void) {
      if (!listeners.size) window.addEventListener('storage', onStorage);
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
        if (!listeners.size) window.removeEventListener('storage', onStorage);
      };
    },
  };
}
