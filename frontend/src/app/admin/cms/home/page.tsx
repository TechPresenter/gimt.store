import { redirect } from 'next/navigation';

/** The homepage is arranged in the design studio now. */
export default function HomeSectionsPage() {
  redirect('/admin/design');
}
