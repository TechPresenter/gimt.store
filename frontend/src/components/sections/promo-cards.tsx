import type { BannerItem } from '@/types/design';
import { Backdrop } from '@/components/ui/backdrop';
import { IconOf } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { paint } from '@/lib/design/paint';
import { Tx } from '@/lib/i18n';
import { BannerCta } from './banner-parts';
import { artworkOf, PROMO_LOOKS } from './looks';
import { liveItems, SNAP_ROW } from './parts';
import { Tied } from './text';

const GRID = { 1: 'md:grid-cols-1', 2: 'md:grid-cols-2', 3: 'md:grid-cols-2 lg:grid-cols-3', 4: 'md:grid-cols-2 xl:grid-cols-4' } as const;

interface PromoCardsProps {
  banners: BannerItem[];
  columns: 2 | 3 | 4;
  /** Path of the list below the edited part. */
  path?: string;
}

/** Small banners, four in a row in the design. Sizes are in em, tied to the width of the card. */
export function PromoCards({ banners, columns, path = 'settings.banners' }: PromoCardsProps) {
  const cards = liveItems(banners);
  if (!cards.length) return null;
  const perRow = Math.min(columns, cards.length) as keyof typeof GRID;
  return (
    <ul data-cols className={cn(SNAP_ROW, 'gap-2.5', GRID[perRow])}>
      {cards.map(({ item, at }) => (
        <PromoCard key={item.id} banner={item} field={(name) => `${path}.${at}.${name}`} roomy={perRow < 3} />
      ))}
    </ul>
  );
}

/** `roomy`: the card is at least half the page wide, so its text may run further. */
function PromoCard({ banner, field, roomy }: { banner: BannerItem; field: (name: string) => string; roomy: boolean }) {
  const { background, cta, icon } = banner;
  const look = PROMO_LOOKS[banner.look];
  const wide = banner.look === 'institution' && !banner.image;
  const picture = artworkOf(banner.image, look.picture, background, { width: 480, height: 400 });
  return (
    <li className="@container w-[88%] shrink-0 snap-start sm:w-[62%] md:w-auto">
      <div
        className="relative isolate flex h-full min-h-[7.8em] flex-col overflow-hidden rounded-xl [font-size:clamp(13px,4.42cqw,17px)] transition-shadow hover:shadow-lift"
        style={{ background: background ? paint(background, look.designed) : look.card }}
      >
        {background && <Backdrop background={background} sizes="(min-width: 768px) 50vw, 90vw" />}
        {picture && (
          <MediaImage
            src={picture.src}
            alt=""
            width={picture.width}
            height={picture.height}
            sizes="280px"
            className={cn('absolute right-0 bottom-0 w-auto max-w-none object-contain object-right-bottom', wide ? 'h-[81%]' : 'right-[2.5%] bottom-[3%] h-[88%] max-w-[46%] max-sm:h-[76%]')}
          />
        )}
        <div className={cn('relative flex grow flex-col items-start pl-[1.394em]', wide ? 'pt-[0.35em] pb-[0.738em]' : 'pt-[0.75em] pb-[0.82em]')}>
          <h2 className="flex items-center gap-[0.45em] text-[1.08em] leading-[1.05] font-bold" style={{ color: banner.title_color ?? look.title }}>
            {icon && <IconOf icon={icon} className="size-[1.45em] shrink-0" />}
            <span className={wide ? 'max-w-[10.2em]' : 'max-w-[16.5em]'}>
              <Tx field={field('title')}>{banner.title}</Tx>
            </span>
          </h2>
          {banner.subtitle && (
            <p
              data-field={field('subtitle')}
              className={cn('mt-[0.3em] line-clamp-2 text-[0.82em] leading-[1.22] font-medium', wide ? 'max-w-[16.5em]' : 'max-w-[15.4em]', roomy && 'md:max-w-[68%]')}
              style={{ color: banner.text_color ?? look.text }}
            >
              <Tied>{banner.subtitle}</Tied>
            </p>
          )}
          {cta && (
            <div className="mt-auto pt-[0.15em]">
              <BannerCta href={cta.url} tone="white" cover className="h-[2.05em] rounded-full px-[1.05em] align-top text-[0.82em]">
                <Tx field={field('cta.label')}>{cta.label}</Tx>
              </BannerCta>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
