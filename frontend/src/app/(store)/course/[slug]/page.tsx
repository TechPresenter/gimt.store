import { TermPage, termMetadata } from '@/components/shop/term-page';
import { requireFeature } from '@/lib/site';

type Props = PageProps<'/course/[slug]'>;

export const generateMetadata = async ({ params, searchParams }: Props) => termMetadata('course', (await params).slug, searchParams);

export default async function CoursePage({ params, searchParams }: Props) {
  await requireFeature('courses');
  return <TermPage type="course" slug={(await params).slug} searchParams={searchParams} />;
}
