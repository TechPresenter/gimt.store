import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TabContent } from '@/components/admin/appearance/tab-content';
import { findTab } from '@/lib/admin/appearance/tabs';

type Props = { params: Promise<{ tab: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: findTab((await params).tab)?.label ?? 'Appearance' };
}

export default async function AppearanceTabPage({ params }: Props) {
  const tab = findTab((await params).tab);
  if (!tab) notFound();
  return <TabContent tab={tab.key} />;
}
