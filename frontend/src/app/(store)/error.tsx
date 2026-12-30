'use client';

import { CloudAlert } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

export default function StoreError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="container-page">
      <EmptyState
        heading="h1"
        icon={<CloudAlert />}
        title="This page did not load"
        text={`Something went wrong on our side. Please try again in a moment.${error.digest ? ` If it keeps happening, tell us this code: ${error.digest}` : ''}`}
        action={
          <>
            <Button onClick={retry}>Try again</Button>
            <Button href="/" variant="outline">
              Go to the homepage
            </Button>
          </>
        }
      />
    </div>
  );
}
