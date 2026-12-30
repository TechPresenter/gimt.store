import { BadgeCheck, Quote } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { Review } from '@/types/api';
import { CouponTicket } from '@/components/content/coupon-ticket';
import { Carousel } from '@/components/ui/carousel';
import { IconOf } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { Stars } from '@/components/ui/stars';
import { cn } from '@/lib/cn';
import { Tx } from '@/lib/i18n';
import { routes } from '@/lib/urls';
import { Title, type SectionProps } from './parts';

/** Delivery, genuine products, returns and support in one line. */
export function TrustBar({ settings: { items }, band }: SectionProps<'trust_bar'>) {
  if (!items.length) return null;
  return (
    <ul
      data-cols
      className={cn('grid grid-cols-2 gap-y-4 lg:grid-cols-[repeat(var(--n),minmax(0,1fr))]', band ? 'gap-x-3' : 'rounded-2xl bg-(--p-f3f0fa,#f3f0fa) px-3 py-4 lg:py-[13px]')}
      style={{ '--n': items.length } as CSSProperties}
    >
      {items.map(({ id, icon, title, text }, i) => (
        <li key={id} className="flex items-center gap-2.5 border-ink-500/40 lg:justify-center lg:gap-5 lg:not-first:border-l">
          <IconOf icon={icon} strokeWidth={1.8} className="size-8 shrink-0 text-(--sec-title,var(--p-7613c4,#7613c4)) lg:size-11" />
          <span className="min-w-0">
            <span className="block text-[13px] leading-tight font-bold text-(--sec-title,var(--color-ink-950)) lg:text-base lg:leading-[calc(22px*var(--fs,1))]">
              <Tx field={`settings.items.${i}.title`}>{title}</Tx>
            </span>
            <span className="block text-xs leading-tight font-medium text-(--sec-text,var(--color-ink-900)) lg:text-[15px] lg:leading-[calc(22px*var(--fs,1))]">
              <Tx field={`settings.items.${i}.text`}>{text}</Tx>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Coupons({ settings, data, align, lead }: SectionProps<'offers'>) {
  const coupons = data.coupons ?? [];
  if (!coupons.length) return null;
  return (
    <>
      <Title heading={settings} align={align ?? 'left'} lead={lead} viewAll={settings.view_all} className="mb-3" />
      <ul data-cols className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {coupons.map((coupon) => (
          <li key={coupon.code}>
            <CouponTicket coupon={coupon} />
          </li>
        ))}
      </ul>
    </>
  );
}

const RAIL = { slideClass: 'basis-[88%] sm:basis-1/2 lg:basis-1/3 2xl:basis-1/4', arrowClass: 'lg:first-of-type:-left-3 lg:last-of-type:-right-3', className: 'mt-4' };

export function Reviews({ settings, data, align, lead }: SectionProps<'reviews'>) {
  const cards = (data.reviews ?? []).map((review) => <ReviewCard key={review.id} review={review} />);
  if (!cards.length) return null;
  return (
    <>
      <Title heading={settings} align={align ?? 'center'} lead={lead} />
      {settings.layout === 'rail' ? (
        <Carousel label="Customer reviews" {...RAIL}>
          {cards}
        </Carousel>
      ) : (
        <Cards count={cards.length}>{cards}</Cards>
      )}
    </>
  );
}

const Cards = ({ count, children }: { count: number; children: ReactNode }) => (
  <div data-cols className={cn('mt-5 grid gap-3', count === 1 ? 'mx-auto max-w-2xl' : 'sm:grid-cols-2', count > 2 && 'lg:grid-cols-3')}>{children}</div>
);
const CARD = 'flex h-full flex-col rounded-card border border-line bg-surface shadow-card';

function ReviewCard({ review: { author_name, rating, title, body, is_verified, product } }: { review: Review }) {
  return (
    <figure className={cn(CARD, 'p-4')}>
      <Stars value={rating} size={16} />
      <blockquote className="mt-2 flex-1">
        {title && <p className="font-semibold text-ink-950">{title}</p>}
        {body && <p className="mt-1 line-clamp-4 leading-relaxed">{body}</p>}
      </blockquote>
      <figcaption className="mt-3 flex items-center gap-2 text-[13px]">
        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-800">
          {author_name.charAt(0).toUpperCase()}
        </span>
        <span className="font-semibold text-ink-950">{author_name}</span>
        {is_verified && (
          <span className="flex items-center gap-1 text-xs text-mint-ink">
            <BadgeCheck size={14} aria-hidden /> Verified buyer
          </span>
        )}
      </figcaption>
      {product && (
        <SmartLink href={routes.product(product.slug)} className="mt-3 flex items-center gap-2.5 border-t border-line pt-3 text-[13px] font-medium text-ink-900 hover:text-brand-700">
          <MediaImage src={product.image} alt="" width={36} height={36} className="size-9 shrink-0 object-contain" />
          <span className="line-clamp-2 leading-snug">{product.name}</span>
        </SmartLink>
      )}
    </figure>
  );
}

/** Quotes typed by the owner. */
export function Testimonials({ settings, align, lead }: SectionProps<'testimonials'>) {
  const { items } = settings;
  if (!items.length) return null;
  const cards = items.map(({ id, name, role, text, rating, image }, i) => (
    <figure key={id} className={cn(CARD, 'relative p-5 pt-6')}>
      <Quote size={34} fill="currentColor" strokeWidth={0} aria-hidden className="absolute top-4 right-4 text-brand-100" />
      {rating > 0 && <Stars value={rating} size={16} className="self-start" />}
      <blockquote className="mt-3 flex-1 text-[15px] leading-relaxed whitespace-pre-line text-ink-900">
        <Tx field={`settings.items.${i}.text`}>{text}</Tx>
      </blockquote>
      <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
        {image ? (
          <MediaImage src={image} alt="" width={96} height={96} sizes="48px" className="size-12 shrink-0 rounded-full object-cover" />
        ) : (
          <span aria-hidden className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-800">
            {name.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="min-w-0">
          <span className="block font-semibold text-ink-950">
            <Tx field={`settings.items.${i}.name`}>{name}</Tx>
          </span>
          {role && (
            <span className="block text-[13px] text-ink-500">
              <Tx field={`settings.items.${i}.role`}>{role}</Tx>
            </span>
          )}
        </span>
      </figcaption>
    </figure>
  ));
  return (
    <>
      <Title heading={settings} align={align ?? 'center'} lead={lead} />
      {cards.length > 3 ? (
        <Carousel label={settings.title || 'What people say'} {...RAIL} slideClass="basis-[88%] sm:basis-1/2 lg:basis-1/3">
          {cards}
        </Carousel>
      ) : (
        <Cards count={cards.length}>{cards}</Cards>
      )}
    </>
  );
}
