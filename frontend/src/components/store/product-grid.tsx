import type { ProductCard as Product } from '@/types/api';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { ProductCard } from './product-card';

const COLUMNS = {
  /** Full width of the page. */
  wide: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7',
  /** Beside a filter column. */
  beside: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5',
} as const;

interface GridProps {
  columns?: keyof typeof COLUMNS;
  className?: string;
}

interface ProductGridProps extends GridProps {
  products: Product[];
  /** How many pictures from the start load eagerly. */
  priorityCount?: number;
}

export function ProductGrid({ products, columns = 'wide', priorityCount = 0, className }: ProductGridProps) {
  return (
    <ul data-grid className={cn('grid gap-2.5 sm:gap-3', COLUMNS[columns], className)}>
      {products.map((product, i) => (
        <li key={product.id} className="min-w-0">
          <ProductCard product={product} priority={i < priorityCount} />
        </li>
      ))}
    </ul>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="flex h-full flex-col rounded-product border border-line bg-surface p-2.5">
      <Skeleton className="aspect-[1.45] w-full" />
      <Skeleton className="mt-3 h-3.5 w-full" />
      <Skeleton className="mt-1.5 h-3.5 w-2/3" />
      <Skeleton className="mt-2 h-3 w-1/2" />
      <div className="mt-3 flex items-center justify-between">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="size-7" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 12, columns = 'wide', className }: GridProps & { count?: number }) {
  return (
    <div role="status" aria-label="Loading products" data-grid className={cn('grid gap-2.5 sm:gap-3', COLUMNS[columns], className)}>
      {Array.from({ length: count }, (_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}
