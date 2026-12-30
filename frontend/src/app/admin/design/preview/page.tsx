import type { Metadata } from 'next';
import { DraftPreview } from '@/components/admin/design/draft-preview';

export const metadata: Metadata = { title: 'Draft of the shop' };

export default function DraftPreviewPage() {
  return <DraftPreview />;
}
