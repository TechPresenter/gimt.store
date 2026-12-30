import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { Collection } from '@/types/api';
import { tileGradient } from '@/components/sections/looks';
import { Icon } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { tone } from '@/lib/design/tones';
import { plural } from '@/lib/format';
import { TName } from '@/lib/i18n';
import { routes } from '@/lib/urls';

const TINTS = [
  ['#efe7fe', '#e2ebfe'],
  ['#fdeedd', '#fbe6f1'],
  ['#e1f3ee', '#e3effd'],
  ['#fdf3dc', '#fdeadb'],
].map(([from = '', to = '']) => tileGradient(tone(from), tone(to)));

export function CollectionTiles({ collections, heading: Heading = 'h3' }: { collections: Collection[]; heading?: 'h2' | 'h3' }) {
  return (
    <ul className={cn('grid grid-cols-2 gap-3 md:grid-cols-3', collections.length === 6 ? '2xl:grid-cols-4' : 'lg:grid-cols-4')}>
      {collections.map(({ id, slug, name, tagline, icon, image, product_count }, i) => (
        <li key={id}>
          <Link href={routes.collection(slug)} className="group relative flex h-full min-h-40 flex-col overflow-hidden rounded-2xl p-4 transition hover:-translate-y-0.5 hover:shadow-lift" style={{ background: TINTS[i % TINTS.length] }}>
            <span className="flex size-11 items-center justify-center rounded-xl bg-surface text-brand-700 shadow-card">
              <Icon name={icon} size={22} />
            </span>
            <Heading className="mt-3 text-base leading-tight sm:text-lg">
              <TName slug={slug}>{name}</TName>
            </Heading>
            {tagline && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink-600">{tagline}</p>}
            <span className="mt-auto flex items-center gap-1.5 pt-3 text-[13px] font-semibold text-brand-700">
              {product_count > 0 ? plural(product_count, 'product') : 'See collection'}
              <ArrowRight size={15} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
            </span>
            {image && <MediaImage src={image} alt="" width={160} height={160} sizes="110px" className="absolute right-2 bottom-2 size-24 object-contain max-sm:hidden" />}
          </Link>
        </li>
      ))}
    </ul>
  );
}
