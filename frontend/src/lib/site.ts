import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { SiteBootstrap } from '@/types/api';
import type { FeatureKey } from '@/types/appearance';
import { apiGetOr } from './api-server';
import { isOn } from './design/features';
import { SITE_FALLBACK } from './site-fallback';

/** Settings and menus for server components. Never throws: the static fallback keeps the shell up. */
// The number is the version of this answer: those still cached from another one must not reach this code.
export const getSite = cache(() => apiGetOr<SiteBootstrap>('/site?version=4', SITE_FALLBACK, { revalidate: 300, tags: ['site'] }));

/** For the pages of a function: they are gone while it is switched off. */
export async function requireFeature(key: FeatureKey) {
  if (!isOn((await getSite()).features, key)) notFound();
}
