import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ControlsLab } from '@/components/admin/design/controls/lab';

export const metadata: Metadata = { title: 'Controls of the visual editor' };

/** Development only: every form of the visual editor in every state, without the editor around it. */
export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <ControlsLab />;
}
