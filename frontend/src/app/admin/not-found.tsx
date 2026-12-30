import { SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';

export default function AdminNotFound() {
  return (
    <Card>
      <h1 className="sr-only">Page not found</h1>
      <EmptyState icon={<SearchX />} title="This page does not exist" text="The address may be mistyped, or the entry was deleted." action={<Button href="/admin">Go to the dashboard</Button>} />
    </Card>
  );
}
