import type { MetadataRoute } from 'next';
import { barColor } from '@/lib/design/theme';
import { getSite } from '@/lib/site';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { settings, design } = await getSite();
  return {
    id: '/',
    name: `${settings.store_name}: ${settings.tagline}`,
    short_name: settings.store_name,
    description: 'Books, e-books, stationery, exam preparation and STEM kits.',
    start_url: '/',
    display: 'standalone',
    lang: 'en-IN',
    categories: ['shopping', 'education', 'books'],
    background_color: '#ffffff',
    theme_color: barColor(design),
    icons: [
      { src: '/images/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/images/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
