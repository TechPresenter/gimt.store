'use client';

import { MessageSquareText } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import type { PageMeta, Review } from '@/types/api';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { Stars } from '@/components/ui/stars';
import { date } from '@/lib/format';
import { REVIEW_STATUS } from '@/lib/order-status';
import { routes } from '@/lib/urls';
import { useApi } from '@/lib/use-api';
import { AccountHeading } from './account-shell';
import { LoadError } from './load-error';

export function ReviewsView() {
  const [page, setPage] = useState(1);
  const { data, meta, error, reload } = useApi<Review[], PageMeta>('/account/reviews', { page });
  return (
    <>
      <AccountHeading title="My reviews" text="We check every review before it appears on the product page." />
      {error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-52 rounded-card" />
      ) : !data.length ? (
        <Card>
          <EmptyState
            icon={<MessageSquareText />}
            title="No reviews yet"
            text="Open a delivered order and tell other students what you think of a product."
            action={<Button href={`${routes.orders}?status=delivered`}>See delivered orders</Button>}
          />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {data.map((review) => (
              <li key={review.id} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                <MediaImage src={review.product?.image} alt="" width={64} height={64} className="size-16 shrink-0 rounded-lg border border-line object-contain p-1" />
                <div className="min-w-0 flex-1">
                  {review.product && (
                    <Link href={routes.product(review.product.slug)} className="font-semibold text-ink-900 hover:text-brand-700">
                      {review.product.name}
                    </Link>
                  )}
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                    <Stars value={review.rating} />
                    {date(review.created_at)}
                    {review.status && <StatusBadge of={REVIEW_STATUS[review.status]} />}
                  </p>
                  {review.status === 'rejected' && (
                    <p className="mt-1 text-[13px]">
                      We did not publish this review. Is that a mistake?{' '}
                      <Link href={routes.contact} className="font-semibold text-brand-700 hover:underline">
                        Write to us
                      </Link>
                    </p>
                  )}
                  {review.title && <p className="mt-2 font-semibold text-ink-900">{review.title}</p>}
                  {review.body && <p className="mt-0.5 break-words whitespace-pre-line">{review.body}</p>}
                  {review.admin_reply && <p className="mt-2 rounded-lg bg-soft px-3 py-2 text-[13px]">Answer from GIMT.Store: {review.admin_reply}</p>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {meta && <Pagination page={page} totalPages={meta.total_pages} onPage={setPage} className="mt-6" />}
    </>
  );
}
