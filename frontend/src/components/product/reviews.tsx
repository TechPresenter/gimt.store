'use client';

import { BadgeCheck, MessageSquareText, PenLine, Store } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ProductDetail, Review, ReviewListMeta } from '@/types/api';
import { Feature } from '@/components/providers/features';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/input';
import { Pagination } from '@/components/ui/pagination';
import { Stars } from '@/components/ui/stars';
import { cn } from '@/lib/cn';
import { date, number, plural } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { ReviewDialog } from './review-dialog';

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'highest', label: 'Highest rating' },
  { value: 'lowest', label: 'Lowest rating' },
];
const FIRST = { page: 1, rating: 0, sort: 'newest' };

interface ReviewsProps {
  product: Pick<ProductDetail, 'name' | 'slug' | 'type' | 'image' | 'rating_avg' | 'rating_count'>;
  /** Page 1, rendered on the server. */
  initial: { reviews: Review[]; meta: ReviewListMeta } | null;
  perPage: number;
}

export function Reviews({ product, initial, perPage }: ReviewsProps) {
  const [view, setView] = useState(FIRST);
  const [writing, setWriting] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const isFirst = view.page === FIRST.page && view.rating === FIRST.rating && view.sort === FIRST.sort;
  const { data, meta, error, loading, reload } = useApi<Review[], ReviewListMeta>(isFirst && initial ? null : `/products/${product.slug}/reviews`, {
    page: view.page,
    rating: view.rating || undefined,
    sort: view.sort,
    per_page: perPage,
  });
  const reviews = isFirst && initial ? initial.reviews : data;
  const listMeta = isFirst && initial ? initial.meta : meta;
  const totals = initial?.meta ?? meta;
  const written = totals?.rating_count ?? 0;
  const average = product.rating_count > 0 ? product.rating_avg : (totals?.rating_avg ?? 0);

  function show(next: Partial<typeof FIRST>) {
    setView({ ...view, page: 1, ...next });
    if (next.page) list.current?.scrollIntoView();
  }

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-4">
      <h2 id="reviews-title" className="mb-3 text-lg sm:text-xl">
        Ratings and reviews
      </h2>
      <div className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-8">
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
          {average > 0 && (
            <div className="mb-4 flex items-center gap-4">
              <span className="text-[40px] leading-none font-extrabold text-ink-950">{average.toFixed(1)}</span>
              <div>
                <Stars value={average} />
                <p className="mt-0.5 text-[13px] text-ink-500">
                  {plural(Math.max(product.rating_count, written), 'rating')}
                  {written > 0 && `, ${plural(written, 'review')}`}
                </p>
              </div>
            </div>
          )}
          {written > 0 && totals && (
            <ul className="mb-5 space-y-0.5">
              {totals.histogram.map((count, i) => {
                const stars = 5 - i;
                const active = view.rating === stars;
                return (
                  <li key={stars}>
                    <button
                      type="button"
                      aria-pressed={active}
                      aria-label={`${stars} stars: ${plural(count, 'review')}. ${active ? 'Show all reviews' : 'Show only these'}`}
                      disabled={!count}
                      onClick={() => show({ rating: active ? 0 : stars })}
                      className={cn('flex min-h-8 w-full items-center gap-2.5 rounded-lg px-2 text-[13px] transition-colors enabled:hover:bg-brand-50 disabled:opacity-55', active && 'bg-brand-50 font-semibold text-brand-700')}
                    >
                      <span className="w-9 text-left whitespace-nowrap">{stars} star</span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                        <span className="block h-full rounded-full bg-star" style={{ width: `${(count / written) * 100}%` }} />
                      </span>
                      <span className="w-6 text-right tabular-nums">{number(count)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <Feature name="review_writing">
            <h3 className="text-sm">Have you used this product?</h3>
            <p className="mt-1 text-[13px] leading-5">Customers who bought it here can write a review. It helps other students choose.</p>
            <Button variant="outline" full icon={<PenLine size={16} />} onClick={() => setWriting(true)} className="mt-3">
              Write a review
            </Button>
          </Feature>
        </div>

        <div ref={list} className="min-w-0 scroll-mt-4">
          {written > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-[13px] text-ink-500">
                {view.rating ? `${plural(listMeta?.total ?? 0, 'review')} with ${plural(view.rating, 'star')}` : plural(written, 'review')}
                {view.rating > 0 && (
                  <button type="button" onClick={() => show({ rating: 0 })} className="ml-2 min-h-8 font-semibold text-brand-700 hover:underline">
                    Show all
                  </button>
                )}
              </p>
              <Select aria-label="Sort reviews" value={view.sort} onChange={(e) => show({ sort: e.target.value })} options={SORTS} className="w-44 [&_select]:h-10 [&_select]:text-[13px]!" />
            </div>
          )}
          {error ? (
            <Alert tone="error" action={<Button size="sm" onClick={reload}>Try again</Button>}>
              {error.message}
            </Alert>
          ) : written === 0 && !loading ? (
            <EmptyState icon={<MessageSquareText />} title="No reviews yet" text="Be the first customer to share what you think of it." compact className="rounded-2xl border border-line" />
          ) : (
            <ul aria-busy={loading} className={cn('space-y-3 transition-opacity', loading && 'opacity-50')}>
              {reviews?.map((review) => (
                <ReviewCard key={review.id} review={review} />
              ))}
            </ul>
          )}
          <Pagination page={view.page} totalPages={listMeta?.total_pages ?? 1} onPage={(page) => show({ page })} className="mt-5" />
        </div>
      </div>
      <ReviewDialog product={product} open={writing} onClose={() => setWriting(false)} />
    </section>
  );
}

function ReviewCard({ review }: { review: Review }) {
  return (
    <li className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars value={review.rating} size={16} />
        {review.title && <h3 className="text-[15px]">{review.title}</h3>}
      </div>
      {review.body && <p className="mt-2 text-sm leading-6 whitespace-pre-line">{review.body}</p>}
      <p className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-500">
        <span className="font-semibold text-ink-900">{review.author_name}</span>
        {review.is_verified && (
          <Badge tone="mint" icon={<BadgeCheck size={13} aria-hidden />}>
            Verified buyer
          </Badge>
        )}
        <time dateTime={review.created_at}>{date(review.created_at)}</time>
      </p>
      {review.admin_reply && (
        <div className="mt-3 rounded-xl bg-soft p-3.5 text-[13px] leading-5">
          <p className="flex items-center gap-1.5 font-semibold text-ink-900">
            <Store size={14} aria-hidden /> Reply from GIMT.Store
          </p>
          <p className="mt-1 whitespace-pre-line">{review.admin_reply}</p>
        </div>
      )}
    </li>
  );
}
