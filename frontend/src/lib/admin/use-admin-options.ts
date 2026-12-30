'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { SelectOption } from '@/components/ui/input';
import type { TermType } from '@/types/api';
import { adminApi } from './api';

/** GET /admin/options */
interface AdminOptions {
  categories: { id: number; name: string; parent_id: number | null }[];
  brands: { id: number; name: string; kind: 'brand' | 'publisher' }[];
  authors: { id: number; name: string }[];
  vendors: { id: number; company: string; status: 'approved' | 'inactive' }[];
  terms: { id: number; type: TermType; name: string }[];
}

export type EntityType = 'category' | 'brand' | 'publisher' | 'author' | 'vendor' | TermType;
export interface Entity {
  id: number;
  name: string;
  /** Parent category. */
  group?: string;
}

const EMPTY: AdminOptions = { categories: [], brands: [], authors: [], vendors: [], terms: [] };
const MAX_AGE = 60_000;

// One copy for every picker on the page.
let current = EMPTY;
let loadedAt = 0;
let request: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load(force = false): Promise<void> {
  if (!force && Date.now() - loadedAt < MAX_AGE) return Promise.resolve();
  request ??= adminApi
    .get<AdminOptions>('/options')
    .then((options) => {
      current = options;
      loadedAt = Date.now();
      listeners.forEach((notify) => notify());
    })
    // Pickers stay empty; the next one that opens asks again.
    .catch(() => undefined)
    .finally(() => {
      request = null;
    });
  return request;
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  void load();
  return () => void listeners.delete(notify);
}

function entitiesOf(options: AdminOptions, type: EntityType): Entity[] {
  switch (type) {
    case 'category': {
      const names = new Map(options.categories.map((c) => [c.id, c.name]));
      return options.categories.map((c) => ({ id: c.id, name: c.name, group: c.parent_id ? names.get(c.parent_id) : undefined }));
    }
    case 'brand':
    case 'publisher':
      return options.brands.filter((b) => b.kind === type);
    case 'author':
      return options.authors;
    case 'vendor':
      return options.vendors.map((v) => ({ id: v.id, name: v.status === 'approved' ? v.company : `${v.company} (inactive)` }));
    default:
      return options.terms.filter((t) => t.type === type);
  }
}

/** Categories, brands, authors, vendors and terms for pickers and filters, loaded once and shared. */
export function useAdminOptions() {
  const options = useSyncExternalStore(subscribe, () => current, () => EMPTY);
  const entities = useCallback((type: EntityType) => entitiesOf(options, type), [options]);
  return useMemo(
    () => ({
      entities,
      /** For <Select> and FilterBar: values are ids. */
      select: (type: EntityType): SelectOption[] => entities(type).map((e) => ({ value: String(e.id), label: e.group ? `${e.group} › ${e.name}` : e.name })),
      /** Call after creating or renaming one of these. */
      reload: () => load(true),
    }),
    [entities],
  );
}
