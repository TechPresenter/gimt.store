import { Layers } from 'lucide-react';
import type { Collection } from '@/types/api';
import { CollectionTiles } from '@/components/content/collection-tiles';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { apiGet } from '@/lib/api-server';
import { buildMetadata } from '@/lib/seo';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () =>
  buildMetadata({
    title: 'Collections',
    description: 'Hand-picked collections for students: new arrivals, best sellers, exam preparation, back to school, combo packs and budget picks under ₹99, ₹199 and ₹499.',
    path: routes.collections,
  });

export default async function CollectionsPage() {
  await requireFeature('collections');
  const collections = (await apiGet<Collection[]>('/collections')) ?? [];
  return (
    <>
      <PageHero crumbs={[{ name: 'Collections', url: routes.collections }]} title="Collections" text="Ready-made picks for a new term, an exam or a small budget." picture={PICTURES.school} />
      <div className="container-page py-7">
        {collections.length > 0 ? (
          <CollectionTiles collections={collections} heading="h2" />
        ) : (
          <EmptyState icon={<Layers />} title="No collections yet" text="Browse the whole store in the meantime." action={<Button href={routes.shop}>See all products</Button>} />
        )}
      </div>
    </>
  );
}
