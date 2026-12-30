'use client';

import { CircleCheck, LogIn, PackageCheck, PackageOpen } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { OrderCard, PageMeta, ProductDetail, Review } from '@/types/api';
import { useAuth } from '@/components/providers/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { Skeleton } from '@/components/ui/skeleton';
import { StarInput } from '@/components/ui/star-input';
import { api } from '@/lib/api-client';
import { useApi, useSubmit } from '@/lib/use-api';
import { routes } from '@/lib/urls';

type ReviewedProduct = Pick<ProductDetail, 'name' | 'slug' | 'type'>;
type Eligibility = 'loading' | 'guest' | 'yes' | 'reviewed' | 'waiting' | 'not_bought';

const FORM_ID = 'review-form';

/** Works out from the customer's own orders whether a review is possible; when unsure the API decides. */
function useEligibility({ slug, type }: ReviewedProduct, active: boolean): Eligibility {
  const { status } = useAuth();
  const member = active && status === 'member';
  const orders = useApi<OrderCard[], PageMeta>(member ? '/account/orders' : null, { per_page: 50 });
  const mine = useApi<Review[]>(member ? '/account/reviews' : null, { per_page: 60 });
  if (status === 'loading') return 'loading';
  if (status === 'guest') return 'guest';
  if (orders.error || mine.error) return 'yes';
  if (!orders.data || !mine.data) return 'loading';
  if (mine.data.some((r) => r.product?.slug === slug)) return 'reviewed';
  const bought = orders.data.filter((o) => o.items.some((i) => i.slug === slug) && !['cancelled', 'pending_payment'].includes(o.status));
  if (bought.some((o) => o.status === 'delivered' || (type === 'digital' && ['paid', 'partially_refunded'].includes(o.payment_status)))) return 'yes';
  if (bought.length) return 'waiting';
  return (orders.meta?.total_pages ?? 1) > 1 ? 'yes' : 'not_bought';
}

export function ReviewDialog({ product, open, onClose }: { product: ReviewedProduct; open: boolean; onClose: () => void }) {
  const { openLogin } = useAuth();
  const eligibility = useEligibility(product, open);
  const [form, setForm] = useState({ rating: 0, title: '', body: '' });
  const [missing, setMissing] = useState(false);
  const [sent, setSent] = useState(false);
  const { run, pending, error, fields } = useSubmit(
    () => api.post<Review>(`/products/${product.slug}/reviews`, { rating: form.rating, title: form.title.trim() || undefined, body: form.body.trim() || undefined }),
    () => setSent(true),
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    setMissing(!form.rating);
    if (form.rating) void run();
  }

  const close = <Button onClick={onClose}>Close</Button>;
  const messages = {
    guest: (
      <EmptyState
        icon={<LogIn />}
        title="Sign in to write a review"
        text="Reviews come from customers who bought the product here, so we need to find your order first."
        action={<Button onClick={() => openLogin()}>Sign in</Button>}
        compact
      />
    ),
    reviewed: <EmptyState icon={<CircleCheck />} title="You have already reviewed this product" text="Thank you. You can see your review and its status in your account." action={<Button href={routes.accountReviews}>My reviews</Button>} compact />,
    waiting: <EmptyState icon={<PackageOpen />} title="Your order is still on its way" text="You can write a review as soon as this product has been delivered to you." action={<Button href={routes.orders}>See my orders</Button>} compact />,
    not_bought: (
      <EmptyState
        icon={<PackageCheck />}
        title="Only buyers can review this product"
        text="We did not find it in your orders. This rule keeps reviews honest: once you have bought it here and received it, you can write one."
        action={close}
        compact
      />
    ),
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Write a review"
      description={product.name}
      footer={
        eligibility === 'yes' && !sent ? (
          <Button type="submit" form={FORM_ID} full loading={pending}>
            Submit review
          </Button>
        ) : undefined
      }
    >
      {sent ? (
        <EmptyState icon={<CircleCheck />} title="Thank you for your review" text="We read every review before it is published. Yours will appear here once it is approved." action={close} compact />
      ) : eligibility === 'loading' ? (
        <div role="status" aria-label="Checking your orders" className="space-y-3">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : eligibility === 'yes' ? (
        <form id={FORM_ID} data-clarity-mask="true" onSubmit={submit} noValidate className="space-y-4">
          {error && !Object.keys(fields).length && <Alert tone="error">{error.message}</Alert>}
          <div>
            <StarInput
              label="Your rating"
              value={form.rating}
              onChange={(rating) => {
                setForm({ ...form, rating });
                setMissing(false);
              }}
            />
            {(missing || fields.rating) && (
              <p role="alert" className="mt-1 text-[13px] font-medium text-rose">
                {fields.rating ?? 'Choose a rating from 1 to 5 stars.'}
              </p>
            )}
          </div>
          <Field label="Headline" hint="Optional, for example: Clear notes, good for revision" error={fields.title}>
            <Input value={form.title} maxLength={120} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label="Your review" hint="What did you like or miss? Who would you recommend it to?" error={fields.body}>
            <Textarea rows={5} value={form.body} maxLength={3000} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </Field>
        </form>
      ) : (
        messages[eligibility]
      )}
    </Modal>
  );
}
