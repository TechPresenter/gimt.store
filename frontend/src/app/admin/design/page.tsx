import type { Metadata } from 'next';
import { DesignStudio } from '@/components/admin/design/studio';

export const metadata: Metadata = { title: 'Design studio' };

export default function DesignPage() {
  return <DesignStudio />;
}
