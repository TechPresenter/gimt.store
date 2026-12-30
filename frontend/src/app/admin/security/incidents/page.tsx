import type { Metadata } from 'next';
import { IncidentPage } from '@/components/admin/security/incidents/incident-page';

export const metadata: Metadata = { title: 'Incidents' };
export default function IncidentsPage() {
  return <IncidentPage />;
}
