'use client';

import { createContext, use } from 'react';
import type { SettingsGroup } from './cards';
import type { AppearanceTab, TabKey } from '@/lib/admin/appearance/tabs';

interface Appearance {
  tab: AppearanceTab;
  /** Opens the tab a field of the design is on, and puts the cursor into it. */
  openField: (part: SettingsGroup['part'], field: string) => void;
  /** Opens a tab, and scrolls to the element with this id. */
  openTab: (tab: TabKey, anchor?: string) => void;
}

export const AppearanceContext = createContext<Appearance | null>(null);

export function useAppearance(): Appearance {
  const context = use(AppearanceContext);
  if (!context) throw new Error('useAppearance is only available in the Appearance section');
  return context;
}
