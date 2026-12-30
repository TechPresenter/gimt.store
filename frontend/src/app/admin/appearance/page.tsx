import { redirect } from 'next/navigation';
import { tabHref } from '@/lib/admin/appearance/tabs';

export default function AppearancePage() {
  redirect(tabHref('general'));
}
