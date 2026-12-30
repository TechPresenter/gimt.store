import { useSyncExternalStore } from 'react';
import { api } from '@/lib/api-client';

export type PlaceKind = 'product' | 'category' | 'collection' | 'exam' | 'class' | 'course' | 'brand' | 'author' | 'post' | 'page';
/** One address of the shop: something a link can open or a product section can show. */
export interface Place {
  kind: PlaceKind;
  path: string;
  slug: string;
  name: string;
  /** Main category of a subcategory. */
  parent?: string;
  image: string | null;
}

interface Entry {
  path: string;
  name: string;
  image: string | null;
}
type Sitemap = Record<'products' | 'categories' | 'terms' | 'brands' | 'authors' | 'collections' | 'posts' | 'pages', Entry[]>;

const MAX_AGE = 120_000;
const slugOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

function placesOf(map: Sitemap): Place[] {
  const as = (kind: PlaceKind, entries: Entry[]): Place[] => entries.map(({ path, name, image }) => ({ kind, path, name, image, slug: slugOf(path) }));
  const mains = new Map(map.categories.map(({ path, name }) => [path, name]));
  const parentOf = (path: string) => mains.get(path.slice(0, path.lastIndexOf('/')));
  return [
    ...as('page', map.pages),
    ...as('category', map.categories).map((place) => ({ ...place, parent: parentOf(place.path) })),
    ...as('collection', map.collections),
    ...(['exam', 'class', 'course'] as const).flatMap((kind) => as(kind, map.terms.filter(({ path }) => path.startsWith(`/${kind}/`)))),
    ...as('brand', map.brands),
    ...as('post', map.posts),
    ...as('author', map.authors),
    ...as('product', map.products),
  ];
}

export interface Directory {
  places: Place[];
  state: 'loading' | 'ready' | 'failed';
}

// One copy for all pickers on the page.
let current: Directory = { places: [], state: 'loading' };
let loadedAt = 0;
let isLoading = false;
const listeners = new Set<() => void>();

function publish(next: Directory) {
  current = next;
  listeners.forEach((notify) => notify());
}

export async function loadDirectory(): Promise<void> {
  if (isLoading || Date.now() - loadedAt < MAX_AGE) return;
  isLoading = true;
  if (current.state === 'failed') publish({ ...current, state: 'loading' });
  try {
    const places = placesOf(await api.get<Sitemap>('/seo/sitemap'));
    loadedAt = Date.now();
    publish({ places, state: 'ready' });
  } catch {
    // What was loaded before stays usable; the panels offer to try again.
    if (!current.places.length) publish({ places: [], state: 'failed' });
  } finally {
    isLoading = false;
  }
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  void loadDirectory();
  return () => void listeners.delete(notify);
}

/** Everything of the shop that has an address, loaded once and shared. */
export const useDirectory = (): Directory => useSyncExternalStore(subscribe, () => current, () => current);

/** Every word has to appear; names that start with the first word come first. */
export function searchPlaces(places: Place[], query: string, limit = 60): Place[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return places.slice(0, limit);
  const found = places.filter((place) => {
    const text = `${place.name} ${place.parent ?? ''} ${place.path}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const first = words[0] ?? '';
  const rank = (place: Place) => (place.name.toLowerCase().startsWith(first) ? 0 : 1);
  return found.sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}
