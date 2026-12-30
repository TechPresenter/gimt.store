import { cn } from '@/lib/cn';

/** Grey shimmer box; size it with classes: <Skeleton className="h-4 w-40" /> */
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('skeleton rounded-md', className)} />;
