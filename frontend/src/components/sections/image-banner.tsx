import { getImageProps } from 'next/image';
import type { CSSProperties } from 'react';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { Tx } from '@/lib/i18n';
import { isMediaPath, mediaLoader } from '@/lib/media';
import { BannerCta } from './banner-parts';
import type { SectionProps } from './parts';

const PLACES = { left: 'items-start text-left', center: 'items-center text-center', right: 'items-end text-right' } as const;
const SHADES = {
  left: 'bg-[linear-gradient(90deg,rgb(8_6_32/0.66),rgb(8_6_32/0.32)_45%,transparent_78%)]',
  center: 'bg-[radial-gradient(75%_120%_at_50%_50%,rgb(8_6_32/0.6),rgb(8_6_32/0.18))]',
  right: 'bg-[linear-gradient(270deg,rgb(8_6_32/0.66),rgb(8_6_32/0.32)_45%,transparent_78%)]',
} as const;

const picture = (src: string, alt: string, first: boolean) =>
  getImageProps({ src, alt, fill: true, sizes: '100vw', loader: isMediaPath(src) ? mediaLoader : undefined, unoptimized: !isMediaPath(src), loading: first ? 'eager' : 'lazy', fetchPriority: first ? 'high' : undefined }).props;

/** One wide picture, with or without words and a button on it. */
export function ImageBanner({ settings, band, lead, full }: SectionProps<'image_banner'>) {
  const { image, mobile_image, alt, url, height, title, text, cta, content_position: place, parallax } = settings;
  if (!image && !title) return null;
  const Heading = lead ? 'h1' : 'h2';
  const words = !!(title || text);
  const wide = image ? picture(image, alt, lead) : null;
  const phone = image && mobile_image ? picture(mobile_image, alt, lead) : null;
  const link = !cta && url ? { href: url, 'aria-label': title || alt || 'Open' } : null;
  return (
    <div
      className={cn('group relative isolate flex min-h-[max(12.5rem,calc(var(--height)*0.72))] overflow-hidden md:min-h-(--height)', !full && 'rounded-2xl', !band && !image && 'bg-hero')}
      style={{ '--height': `${height}px` } as CSSProperties}
    >
      {wide && (
        <picture>
          {phone && <source media="(max-width: 767px)" srcSet={phone.srcSet ?? phone.src} sizes="100vw" />}
          {/* eslint-disable-next-line @next/next/no-img-element -- art direction needs <picture>; the address comes from next/image */}
          <img {...wide} alt={alt} className={cn('-z-10 object-cover', parallax ? 'parallax' : link && 'transition-transform duration-500 group-hover:scale-[1.02]')} />
        </picture>
      )}
      {wide && words && <div aria-hidden className={cn('absolute inset-0 -z-10 max-md:bg-[rgb(8_6_32/0.52)] max-md:bg-none', SHADES[place])} />}
      {(words || cta) && (
        <div className={cn('relative flex w-full flex-col justify-center px-5 py-8 sm:px-10 lg:px-16', full && 'mx-auto max-w-(--shell,1536px)', PLACES[place])}>
          {title && (
            <Heading data-field="settings.title" className="max-w-2xl text-[28px] leading-[1.12] font-extrabold tracking-[-0.01em] text-(--sec-title,#ffffff) sm:text-4xl lg:text-[44px]">
              <Tx>{title}</Tx>
            </Heading>
          )}
          {text && (
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed font-medium whitespace-pre-line text-(--sec-text,#ffffff) sm:text-lg">
              <Tx field="settings.text">{text}</Tx>
            </p>
          )}
          {cta && (
            <BannerCta href={cta.url} tone="yellow" className="mt-6 h-11 rounded-xl px-7 text-base">
              <Tx field="settings.cta.label">{cta.label}</Tx>
            </BannerCta>
          )}
        </div>
      )}
      {link && <SmartLink {...link} className="absolute inset-0 rounded-[inherit] focus-visible:-outline-offset-4" />}
    </div>
  );
}
