import { SquareCheckBig } from 'lucide-react';
import type { BannerItem } from '@/types/design';
import { Backdrop } from '@/components/ui/backdrop';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { paint } from '@/lib/design/paint';
import { Tx } from '@/lib/i18n';
import { BannerCta } from './banner-parts';
import { artworkOf, TRIO_LOOKS } from './looks';
import { liveItems, SNAP_ROW, type SectionProps } from './parts';
import { Tied } from './text';

/** Two or three large banners in a row. Sizes are in em, tied to the width of the card. */
export function TrioBanners({ settings }: SectionProps<'trio_banners'>) {
  const cards = liveItems(settings.banners);
  if (!cards.length) return null;
  const three = settings.columns === 3 && cards.length > 2;
  return (
    <ul data-cols className={cn(SNAP_ROW, 'gap-3', cards.length > 1 && 'md:grid-cols-2', three && 'lg:grid-cols-3')}>
      {cards.map(({ item, at }, i) => (
        <TrioCard key={item.id} banner={item} at={at} last={three && i === cards.length - 1 && cards.length % 2 === 1} />
      ))}
    </ul>
  );
}

function TrioCard({ banner, at, last }: { banner: BannerItem; at: number; last: boolean }) {
  const { background, cta } = banner;
  const look = TRIO_LOOKS[banner.look];
  const picture = artworkOf(banner.image, look.picture, background, { width: 640, height: 480 });
  const text = { color: banner.text_color ?? look.text };
  const field = (name: string) => `settings.banners.${at}.${name}`;
  return (
    <li className={cn('@container w-[90%] shrink-0 snap-start sm:w-[68%] md:w-auto', last && 'md:max-lg:col-span-2')}>
      <div
        className="relative isolate flex h-full min-h-[13.1em] flex-col overflow-hidden rounded-2xl [font-size:clamp(12px,3.18cqw,16.5px)] transition-shadow hover:shadow-lift"
        style={{ background: background ? paint(background, look.designed) : look.card }}
      >
        {background && <Backdrop background={background} sizes="(min-width: 768px) 50vw, 90vw" />}
        {picture && (
          <MediaImage src={picture.src} alt="" width={picture.width} height={picture.height} sizes="320px" className="absolute right-[4%] bottom-[2%] h-[90%] w-auto max-w-[54%] object-contain object-right-bottom max-sm:max-w-[48%] lg:max-xl:max-w-[47%]" />
        )}
        <div className="relative flex grow flex-col items-start pt-[1.1em] pb-[0.816em] pl-[2em] lg:max-xl:pl-[1.3em]">
          <h2
            className={cn('leading-tight font-extrabold tracking-[-0.01em]', banner.title.length > 18 ? 'text-[1.45em] sm:text-[1.74em] lg:max-xl:text-[1.5em]' : 'text-[1.5em] sm:text-[1.95em] lg:max-xl:text-[1.55em]')}
            style={{ color: banner.title_color ?? look.title }}
          >
            <Tx field={field('title')}>{banner.title}</Tx>
          </h2>
          {banner.subtitle && (
            <p data-field={field('subtitle')} className="mt-[0.1em] max-w-[13.5em] text-[1.08em] leading-[1.18] font-medium text-pretty" style={text}>
              <Tied>{banner.subtitle}</Tied>
            </p>
          )}
          {banner.bullets.length > 0 && (
            <ul className="mt-[0.55em] space-y-[0.02em] text-[0.97em] font-medium" style={text}>
              {banner.bullets.slice(0, 3).map((bullet, i) => (
                <li key={i} className="flex items-center gap-[0.75em]">
                  <SquareCheckBig aria-hidden strokeWidth={2.4} className="size-[1.05em]" style={{ color: banner.text_color ?? look.check }} />
                  <Tx field={field(`bullets.${i}`)}>{bullet}</Tx>
                </li>
              ))}
            </ul>
          )}
          {banner.badge && (
            <p className="relative mt-[0.55em] -ml-[0.2em] px-[1.35em] py-[0.32em] text-[1.06em] font-semibold text-white">
              <span aria-hidden className="absolute inset-0 -skew-x-12 rounded-[0.25em] bg-linear-to-r from-tag-from to-tag-to" />
              <span className="relative">
                <Tx field={field('badge')}>{banner.badge}</Tx>
              </span>
            </p>
          )}
          {cta && (
            <div className="mt-auto pt-[0.15em]">
              <BannerCta href={cta.url} tone={look.cta} cover className="-ml-[0.0833em] h-[2.4em] rounded-full px-[1.4em] align-top text-[0.96em] lg:max-xl:-ml-[0.054em]">
                <Tx field={field('cta.label')}>{cta.label}</Tx>
              </BannerCta>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
