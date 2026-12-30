import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { ToastProvider } from '@/components/providers/toast';
import { SITE_URL } from '@/lib/env';
import { getSite } from '@/lib/site';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const { settings: s, design } = await getSite();
  const { favicon } = design.header;
  return {
    metadataBase: new URL(SITE_URL),
    applicationName: s.store_name,
    title: { default: `${s.store_name}: ${s.tagline}`, template: `%s | ${s.store_name}` },
    description: 'Books, e-books, stationery, exam preparation, STEM kits and student essentials for schools, colleges and competitive exams across India.',
    formatDetection: { telephone: false, email: false, address: false },
    icons: {
      icon: favicon ?? [
        { url: '/images/brand/favicon.ico', sizes: 'any' },
        { url: '/images/brand/mark.svg', type: 'image/svg+xml' },
      ],
      apple: favicon ?? '/images/brand/apple-touch-icon.png',
    },
    verification: {
      google: s.verification.google || undefined,
      other: {
        ...(s.verification.bing && { 'msvalidate.01': s.verification.bing }),
        ...(s.verification.facebook && { 'facebook-domain-verification': s.verification.facebook }),
      },
    },
  };
}

export const viewport: Viewport = { themeColor: '#2e1a8c', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // Before React starts, a small script may note on <html> that the visitor has closed the sale bar, and extensions of the
    // visitor's browser leave their marks on <body>.
    <html lang="en-IN" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
