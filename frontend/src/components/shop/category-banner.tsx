import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CategoryDetail } from '@/types/api';
import { MediaImage } from '@/components/ui/media-image';
import { isOn } from '@/lib/design/features';
import { tone } from '@/lib/design/tones';
import { TName } from '@/lib/i18n';
import { plural } from '@/lib/format';
import { getSite } from '@/lib/site';
import type { Landing } from './category-landings';

/** Wide banner of a parent category: its colours, artwork and three plain facts. */
export async function CategoryBanner({ category, landing, children }: { category: CategoryDetail; landing: Landing | undefined; children?: ReactNode }) {
  const text = category.description ?? category.tagline;
  const { features } = await getSite();
  const points = (!isOn(features, 'buying') && landing?.pointsWithoutBuying) || landing?.points;
  return (
    <header
      className="relative isolate overflow-hidden rounded-2xl"
      style={{ backgroundColor: tone(category.tint ?? 'var(--color-tile-3)'), backgroundImage: landing?.gradient }}
    >
      <span aria-hidden className="absolute -top-24 right-[6%] -z-10 size-80 rounded-full bg-white/45 blur-2xl" />
      <span aria-hidden className="absolute -bottom-40 left-[30%] -z-10 size-72 rounded-full bg-white/30 blur-3xl" />
      <div className="grid items-center gap-x-6 px-5 py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-8 sm:py-8 lg:px-12">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-ink-900/75">{plural(category.product_count, 'product')}</p>
          <h1 className="mt-1 text-[26px] leading-[1.15] font-extrabold text-ink-950 sm:text-[34px] lg:text-[40px]">
            <TName slug={category.slug}>{category.name}</TName>
          </h1>
          {text && <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-900/80 sm:text-base">{text}</p>}
          {points && (
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
              {points.map((point) => (
                <li key={point} className="flex items-center gap-2 text-[13px] font-semibold text-ink-900 sm:text-sm">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-600 text-on-brand">
                    <Check size={13} strokeWidth={3} aria-hidden />
                  </span>
                  {point}
                </li>
              ))}
            </ul>
          )}
          {children && <div className="mt-5">{children}</div>}
        </div>
        <MediaImage
          src={category.image}
          alt=""
          width={420}
          height={315}
          sizes="(min-width: 1024px) 360px, 240px"
          preload
          className="h-auto max-h-60 w-60 object-contain drop-shadow-[0_18px_22px_rgb(30_11_75/0.18)] max-sm:hidden lg:w-80 xl:mr-10"
        />
      </div>
    </header>
  );
}
