import type { Metadata } from 'next';
import { PageEdit } from '@/components/admin/catalog/content/page-editor';

export const metadata: Metadata = { title: 'Edit page' };

export default async function EditPagePage({ params }: { params: Promise<{ id: string }> }) {
  return <PageEdit id={(await params).id} />;
}
