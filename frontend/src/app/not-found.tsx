import type { Metadata } from 'next';
import Link from 'next/link';
import { NotFoundView } from '@/components/store/not-found-view';
import { MediaImage } from '@/components/ui/media-image';
import { getSite } from '@/lib/site';

export const metadata: Metadata = { title: 'Page not found' };

/** For notFound() outside the store layout, e.g. in the admin area. */
export default async function NotFound() {
  const { design, settings } = await getSite();
  return (
    <main>
      <div className="container-page border-b border-line py-4">
        <Link href="/" aria-label={`${settings.store_name} home`} className="inline-block">
          <MediaImage src={design.header.logo} alt="" width={236} height={48} className="h-10 w-auto" />
        </Link>
      </div>
      <NotFoundView />
    </main>
  );
}
