import Link from 'next/link';
import type { Brand } from '@/types/api';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { routes } from '@/lib/urls';
import { Marquee } from './marquee';
import { Title, type SectionProps } from './parts';

const SECONDS_PER_LOGO = 3.5;

/** `moving`: the logo slides into view, too fast for loading it only then. */
function BrandLogo({ brand: { slug, name, logo }, className, moving }: { brand: Brand; className: string; moving?: boolean }) {
  return (
    <Link href={routes.brand(slug)} className={cn('flex h-[70px] items-center justify-center', className)}>
      {logo ? (
        <MediaImage src={logo} alt={name} width={200} height={120} sizes="160px" loading={moving ? 'eager' : 'lazy'} fetchPriority={moving ? 'low' : undefined} className="max-h-[54px] w-auto max-w-[86%] object-contain" />
      ) : (
        <span className="line-clamp-2 text-center text-[15px] leading-tight font-bold text-ink-900">{name}</span>
      )}
    </Link>
  );
}

const CARD = 'rounded-xl border border-line bg-white px-2.5 transition hover:border-brand-300 hover:shadow-card';
const PLAIN = 'rounded-xl bg-white px-2.5 transition hover:opacity-75';

/** Logo tiles in one row on wide screens, in rows of eight when there are many. */
export function BrandRow({ brands, plain }: { brands: Brand[]; plain?: boolean }) {
  return (
    <ul data-cols className={cn('mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5', brands.length > 12 ? 'xl:grid-cols-8' : 'xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none')}>
      {brands.map((brand) => (
        <li key={brand.id}>
          <BrandLogo brand={brand} className={plain ? PLAIN : CARD} />
        </li>
      ))}
    </ul>
  );
}

export function Brands({ settings, data, align, lead }: SectionProps<'brands'>) {
  const brands = data.brands ?? [];
  if (!brands.length) return null;
  return (
    <>
      <Title heading={settings} align={align ?? 'center'} lead={lead} />
      {settings.style === 'marquee' ? (
        <Marquee label={settings.title || 'Brands'} seconds={Math.max(20, brands.length * SECONDS_PER_LOGO)} className="mt-4">
          {brands.map((brand) => (
            <li key={brand.id} className="shrink-0">
              <BrandLogo brand={brand} moving className={cn(PLAIN, 'w-36')} />
            </li>
          ))}
        </Marquee>
      ) : (
        <BrandRow brands={brands} plain={settings.style === 'plain'} />
      )}
    </>
  );
}
