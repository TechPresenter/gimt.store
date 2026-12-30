'use client';

import { ErrorState } from '@/components/admin/kit/states';
import { Card } from '@/components/ui/card';

export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <Card>
      <h1 className="sr-only">Something went wrong</h1>
      <ErrorState message="This page stopped working. Try again; if it happens once more, reload the browser tab." onRetry={reset} />
    </Card>
  );
}
