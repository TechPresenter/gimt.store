import { Preview } from '@/components/preview/preview';
import { getSite } from '@/lib/site';

/** Shows a design document that the visual editor sends with postMessage. */
export default async function PreviewPage() {
  return <Preview site={await getSite()} />;
}
