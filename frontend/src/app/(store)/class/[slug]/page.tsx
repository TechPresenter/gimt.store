import { TermPage, termMetadata } from '@/components/shop/term-page';
import { requireFeature } from '@/lib/site';

type Props = PageProps<'/class/[slug]'>;

export const generateMetadata = async ({ params, searchParams }: Props) => termMetadata('class', (await params).slug, searchParams);

export default async function ClassPage({ params, searchParams }: Props) {
  await requireFeature('classes');
  return <TermPage type="class" slug={(await params).slug} searchParams={searchParams} />;
}
