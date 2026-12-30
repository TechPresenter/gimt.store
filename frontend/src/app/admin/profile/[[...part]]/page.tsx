import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProfilePart } from '@/components/admin/profile/profile-part';
import { partAt } from '@/components/admin/profile/parts';

type Props = { params: Promise<{ part?: string[] }> };

const partOf = async ({ params }: Props) => partAt(['/admin/profile', ...((await params).part ?? [])].join('/'));

export async function generateMetadata(props: Props): Promise<Metadata> {
  const part = await partOf(props);
  return { title: !part || part.key === 'personal' ? 'My profile' : `${part.label} · My profile` };
}

export default async function ProfilePage(props: Props) {
  const part = await partOf(props);
  if (!part) notFound();
  return <ProfilePart part={part.key} />;
}
