'use client';

import { useAdmin } from '@/lib/admin/session';
import { resourceOf, tabHref, TABS, type TabKey } from '@/lib/admin/appearance/tabs';
import { TabRow } from '../kit/tab-row';

export function TabDock({ active }: { active: TabKey }) {
  const { can } = useAdmin();
  return (
    <TabRow
      label="Appearance"
      active={active}
      tabs={TABS.filter(({ key }) => can(resourceOf(key))).map(({ key, label, Icon }) => ({ key, label, href: tabHref(key), icon: <Icon size={16} aria-hidden /> }))}
    />
  );
}
