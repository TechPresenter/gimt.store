'use client';

import type { AdminLook, AdminLookState } from '@/types/appearance';
import { useToast } from '@/components/providers/toast';
import { useSubmit } from '@/lib/use-api';
import { adminApi } from '../api';
import { refreshShop } from '../refresh-shop';
import { useAdminData } from '../use-admin-data';
import { useLook } from './context';
import { lookCss } from './css';

/** The saved look with its history, and the ways to change it. A saved look shows in this window at once, in others with the next page load. */
export function useLookState() {
  const { data, error, reload, setData } = useAdminData<AdminLookState>('/look');
  const { setLook } = useLook();
  const toast = useToast();

  function taken(state: AdminLookState) {
    setData(state);
    setLook(state.look, lookCss(state.look));
    toast.success('Saved. Everybody in the panel sees this look now.');
    // The login page and the first paint of every page come from the web server's cache.
    void refreshShop();
  }
  const save = useSubmit((look: AdminLook) => adminApi.put<AdminLookState>('/look', { look }), taken);
  const restore = useSubmit((id: number) => adminApi.post<AdminLookState>(`/look/history/${id}/restore`), taken);

  return { state: data, error, reload, save, restore };
}
