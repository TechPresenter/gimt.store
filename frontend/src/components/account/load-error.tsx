import type { ApiError } from '@/lib/api-client';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

export function LoadError({ error, onRetry }: { error: ApiError | string; onRetry: () => void }) {
  return (
    <Alert
      tone="error"
      title="This page could not be loaded"
      action={
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      }
    >
      {typeof error === 'string' ? error : error.message}
    </Alert>
  );
}
