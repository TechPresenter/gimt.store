import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AdminApp } from '@/components/admin/shell/admin-app';
import { lookCss } from '@/lib/admin/look/css';
import { LOOK_STYLE, lookScript } from '@/lib/admin/look/mine';
import { getAdminLook } from '@/lib/admin/look/server';

export const metadata: Metadata = {
  title: { default: 'Admin panel', template: '%s | GIMT.Store Admin' },
  description: null,
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const look = await getAdminLook();
  return (
    <>
      {/* Invoices, labels and packing slips are printed without it, black on white. */}
      <style id={LOOK_STYLE} media="screen" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: lookCss(look) }} />
      <script dangerouslySetInnerHTML={{ __html: lookScript(look) }} />
      <AdminApp look={look}>{children}</AdminApp>
    </>
  );
}
