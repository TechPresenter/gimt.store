import { TermPage, termMetadata } from '@/components/shop/term-page';
import { requireFeature } from '@/lib/site';

type Props = PageProps<'/exam/[slug]'>;

export const generateMetadata = async ({ params, searchParams }: Props) => termMetadata('exam', (await params).slug, searchParams);

export default async function ExamPage({ params, searchParams }: Props) {
  await requireFeature('exams');
  return <TermPage type="exam" slug={(await params).slug} searchParams={searchParams} />;
}
