'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import type { TabKey } from '@/lib/admin/appearance/tabs';

const loading = () => (
  <div role="status" aria-label="Loading" className="grid gap-3.5">
    <Skeleton className="h-52 rounded-2xl" />
    <Skeleton className="h-16 rounded-2xl" />
    <Skeleton className="h-16 rounded-2xl" />
  </div>
);

const CONTENT: Record<TabKey, ComponentType> = {
  general: dynamic(() => import('./content/general').then((tab) => tab.GeneralTab), { loading }),
  themes: dynamic(() => import('./content/themes').then((tab) => tab.ThemesTab), { loading }),
  admin: dynamic(() => import('./content/admin').then((tab) => tab.AdminTab), { loading }),
  website: dynamic(() => import('./content/website').then((tab) => tab.WebsiteTab), { loading }),
  layout: dynamic(() => import('./content/layout').then((tab) => tab.LayoutTab), { loading }),
  header: dynamic(() => import('./content/header').then((tab) => tab.HeaderTab), { loading }),
  footer: dynamic(() => import('./content/footer').then((tab) => tab.FooterTab), { loading }),
  colors: dynamic(() => import('./content/colors').then((tab) => tab.ColorsTab), { loading }),
  elements: dynamic(() => import('./content/elements').then((tab) => tab.ElementsTab), { loading }),
  motion: dynamic(() => import('./content/motion').then((tab) => tab.MotionTab), { loading }),
  floating: dynamic(() => import('./content/floating').then((tab) => tab.FloatingTab), { loading }),
  features: dynamic(() => import('./content/features').then((tab) => tab.FeaturesTab), { loading }),
  mobile: dynamic(() => import('./content/mobile').then((tab) => tab.MobileTab), { loading }),
  code: dynamic(() => import('./content/code').then((tab) => tab.CodeTab), { loading }),
  advanced: dynamic(() => import('./content/advanced').then((tab) => tab.AdvancedTab), { loading }),
};

export function TabContent({ tab }: { tab: TabKey }) {
  const Content = CONTENT[tab];
  return <Content />;
}
