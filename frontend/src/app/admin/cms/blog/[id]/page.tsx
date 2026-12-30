import type { Metadata } from 'next';
import { PostEdit } from '@/components/admin/catalog/content/post-editor';

export const metadata: Metadata = { title: 'Edit article' };

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  return <PostEdit id={(await params).id} />;
}
