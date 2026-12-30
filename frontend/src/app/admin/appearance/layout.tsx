import type { ReactNode } from 'react';
import { AppearanceFrame } from '@/components/admin/appearance/frame';

export default function AppearanceLayout({ children }: { children: ReactNode }) {
  return <AppearanceFrame>{children}</AppearanceFrame>;
}
