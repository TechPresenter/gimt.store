import type { Metadata } from 'next';
import { SiteControl } from '@/components/admin/security/emergency/site-control';

export const metadata: Metadata = { title: 'Site control' };
export default function SiteControlRoute() {
  return <SiteControl />;
}
