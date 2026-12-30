import type { Metadata } from 'next';
import { TemplateEditor } from '@/components/admin/email/template/template-editor';

export const metadata: Metadata = { title: 'Edit mail' };

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  return <TemplateEditor templateKey={(await params).key} />;
}
