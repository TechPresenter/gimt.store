import { notFound } from 'next/navigation';

/** Sends unknown admin addresses to the "not found" page inside the panel instead of the one of the store. */
export default function MissingAdminPage() {
  notFound();
}
