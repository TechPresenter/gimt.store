import { UnsubscribePanel } from '@/components/content/unsubscribe-panel';
import { buildMetadata } from '@/lib/seo';

export const generateMetadata = () => buildMetadata({ title: 'Unsubscribe', path: '/unsubscribe', noindex: true });

export default async function UnsubscribePage({ searchParams }: PageProps<'/unsubscribe'>) {
  const { token } = await searchParams;
  return (
    <div className="container-page">
      <UnsubscribePanel token={typeof token === 'string' && token ? token : null} />
    </div>
  );
}
