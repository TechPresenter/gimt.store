import 'server-only';
import { cache } from 'react';
import type { AdminLook } from '@/types/appearance';
import { apiGetOr } from '@/lib/api-server';
import { STANDARD_LOOK } from './standard';

/** The look set for everybody, for the first paint and the login page. The original design while the API does not answer. */
export const getAdminLook = cache(async () => (await apiGetOr<{ look: AdminLook }>('/admin-look', { look: STANDARD_LOOK }, { revalidate: 300, tags: ['admin-look'] })).look);
