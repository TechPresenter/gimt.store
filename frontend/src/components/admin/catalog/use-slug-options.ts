'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { adminApi } from '@/lib/admin/api';
import { fetchAll } from '@/lib/admin/csv';
import { errorMessage } from '@/lib/api-client';
import type { AdminAuthor, AdminBrand, AdminCategory, AdminCollection, AdminTerm } from '@/types/admin';
import type { TermType } from '@/types/api';

export type SlugType = 'category' | 'brand' | 'author' | TermType;
export interface SlugOption {
  slug: string;
  name: string;
}

export interface SlugOptions {
  of: (type: SlugType) => SlugOption[];
  collections: AdminCollection[];
}

/** Everything a product rule can name, by its web name. Loaded while `active`, once per page. */
export function useSlugOptions(active: boolean): SlugOptions | null {
  const toast = useToast();
  const [options, setOptions] = useState<SlugOptions | null>(null);
  const wanted = active && !options;

  useEffect(() => {
    if (!wanted) return;
    let current = true;
    Promise.all([adminApi.get<AdminCategory[]>('/categories'), fetchAll<AdminBrand>('/brands', {}), fetchAll<AdminAuthor>('/authors', {}), fetchAll<AdminTerm>('/terms', {}), fetchAll<AdminCollection>('/collections', {})])
      .then(([tree, brands, authors, terms, collections]) => {
        if (!current) return;
        const categories = tree.flatMap((main) => [main, ...main.children.map((child) => ({ slug: child.slug, name: `${main.name} › ${child.name}` }))]);
        setOptions({ collections, of: (type) => (type === 'category' ? categories : type === 'brand' ? brands : type === 'author' ? authors : terms.filter((term) => term.type === type)) });
      })
      .catch((error: unknown) => current && toast.error(errorMessage(error)));
    return () => {
      current = false;
    };
  }, [wanted, toast]);

  return options;
}
