'use client';

import { CircleAlert, FileQuestionMark, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import type { ApiError } from '@/lib/api-client';

export function ErrorState({ message, onRetry, compact }: { message: string; onRetry?: () => void; compact?: boolean }) {
  return (
    <EmptyState
      compact={compact}
      icon={<CircleAlert />}
      title="This could not be loaded"
      text={message}
      action={
        onRetry && (
          <Button variant="outline" icon={<RefreshCw size={16} />} onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  );
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <Skeleton className="h-9 w-64 rounded-lg" />
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Skeleton className="h-96 rounded-card" />
        <Skeleton className="h-64 rounded-card" />
      </div>
    </div>
  );
}

interface LoadedProps<T> {
  /** Result of useAdminData. */
  of: { data: T | null; error: ApiError | null; reload: () => void };
  /** Where "Go back" leads when the record does not exist. */
  backHref?: string;
  skeleton?: ReactNode;
  children: (data: T) => ReactNode;
}

/** Skeleton, "not found" and error screens around a page that needs one record. */
export function Loaded<T>({ of: { data, error, reload }, backHref, skeleton, children }: LoadedProps<T>) {
  if (data !== null) return children(data);
  if (!error) return skeleton ?? <PageSkeleton />;
  return (
    <Card>
      {error.status === 404 ? (
        <EmptyState icon={<FileQuestionMark />} title="Not found" text={error.message} action={backHref && <Button href={backHref}>Go back</Button>} />
      ) : (
        <ErrorState message={error.message} onRetry={reload} />
      )}
    </Card>
  );
}
