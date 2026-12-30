import { redirect } from 'next/navigation';

/** Banners are part of the design now. */
export default function BannersPage() {
  redirect('/admin/design');
}
