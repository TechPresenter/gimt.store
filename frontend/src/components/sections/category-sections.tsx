import { ArrowRight } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { CategoryNode, Term, TermType } from '@/types/api';
import type { Tile } from '@/types/design';
import { Pill } from '@/components/ui/badge';
import { Icon, IconOf } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { tone } from '@/lib/design/tones';
import { plural } from '@/lib/format';
import { T, TName, Tx } from '@/lib/i18n';
import { routes, termUrl } from '@/lib/urls';
import { categoryLook, tileGradient, tileTint } from './looks';
import { SNAP_ROW, Title, type SectionProps } from './parts';
import { TwoLines } from './text';

const TILE_LABEL = 'max-w-full truncate text-[13px] leading-[calc(17px*var(--fs,1))] font-semibold xl:text-sm xl:leading-[calc(18px*var(--fs,1))] 2xl:text-[15px]';
const TILE_TEXT = 'max-w-full truncate text-xs leading-[calc(17px*var(--fs,1))] font-medium 2xl:text-[13.5px]';

/** Small tiles with a picture and two short lines, ten in a row in the design. */
export function CategoryStrip({ settings: { tiles, shape } }: SectionProps<'category_strip'>) {
  if (!tiles.length) return null;
  const columns = { '--md': Math.min(5, tiles.length), '--xl': Math.min(10, tiles.length) } as CSSProperties;
  return (
    <nav aria-label="Popular categories">
      <ul data-cols className={cn(SNAP_ROW, 'gap-2 md:grid-cols-[repeat(var(--md),minmax(0,1fr))] md:gap-[7px] xl:grid-cols-[repeat(var(--xl),minmax(0,1fr))]')} style={columns}>
        {tiles.map((tile, i) => (
          <li key={tile.id} className="w-[31%] shrink-0 snap-start sm:w-[22%] md:w-auto">
            {shape === 'circle' ? <CircleTile tile={tile} at={i} /> : <CardTile tile={tile} at={i} />}
          </li>
        ))}
      </ul>
    </nav>
  );
}

const ground = ({ tint }: Tile, at: number) => ({ background: tint ? tone(tint) : tileTint(at) });

const Lines = ({ tile, at, on }: { tile: Tile; at: number; on: 'tile' | 'section' }) => (
  <>
    <span className={cn(TILE_LABEL, on === 'tile' ? 'mt-1 text-(--own-title,var(--color-ink-950))' : 'mt-2 text-(--sec-title,var(--color-ink-950))')}>
      <Tx field={`settings.tiles.${at}.label`}>{tile.label}</Tx>
    </span>
    {tile.text && (
      <span className={cn(TILE_TEXT, on === 'tile' ? 'text-(--own-text,var(--color-ink-900))' : 'text-(--sec-text,var(--color-ink-600))')}>
        <Tx field={`settings.tiles.${at}.text`}>{tile.text}</Tx>
      </span>
    )}
  </>
);

function CardTile({ tile, at }: { tile: Tile; at: number }) {
  return (
    <SmartLink
      href={tile.url}
      className="group flex h-[calc(70px+34px*var(--fs,1))] flex-col items-center rounded-xl px-1 pt-1.5 text-center transition hover:-translate-y-0.5 hover:shadow-lift xl:h-[calc(63px+36px*var(--fs,1))] xl:pt-[3px]"
      style={ground(tile, at)}
    >
      <span className="relative flex h-[50px] w-20 items-center justify-center xl:h-[52px]">
        {tile.image ? (
          <MediaImage src={tile.image} alt="" fill sizes="80px" className="object-contain transition-transform duration-200 group-hover:scale-105" />
        ) : (
          tile.icon && <IconOf icon={tile.icon} size={32} strokeWidth={1.7} className="text-brand-700" />
        )}
      </span>
      <Lines tile={tile} at={at} on="tile" />
    </SmartLink>
  );
}

function CircleTile({ tile, at }: { tile: Tile; at: number }) {
  return (
    <SmartLink href={tile.url} className="group flex flex-col items-center text-center">
      <span className="flex size-20 items-center justify-center overflow-hidden rounded-full transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-lift xl:size-24" style={ground(tile, at)}>
        {tile.image ? (
          <MediaImage src={tile.image} alt="" width={128} height={128} sizes="96px" className="size-[72%] object-contain transition-transform duration-200 group-hover:scale-105" />
        ) : (
          tile.icon && <IconOf icon={tile.icon} size={34} strokeWidth={1.7} className="text-brand-700" />
        )}
      </span>
      <Lines tile={tile} at={at} on="section" />
    </SmartLink>
  );
}

/** Exams as chips beside the title. */
export function ExamRow({ settings, data, align, lead }: SectionProps<'books_by_exam'>) {
  const exams = (data.exams ?? []).slice(0, settings.limit);
  if (!exams.length) return null;
  const centred = align === 'center';
  return (
    <Title heading={settings} align={align ?? 'left'} lead={lead} viewAll={settings.view_all}>
      <ul data-al className={cn('flex gap-2.5 xl:max-2xl:gap-2', centred ? 'flex-wrap justify-center' : 'scrollbar-none -mr-4 overflow-x-auto pr-4 lg:mr-0 lg:pr-0 lg:pl-3')}>
        {exams.map(({ id, slug, name }) => (
          <li key={id}>
            <Pill href={routes.exam(slug)} className="xl:max-2xl:px-3">
              <TName slug={slug}>{name}</TName>
            </Pill>
          </li>
        ))}
      </ul>
    </Title>
  );
}

interface CategoryCard {
  key: string;
  url: string;
  name: React.ReactNode;
  image: string | null;
  icon: string | null;
  background: string;
}

const catalogCard = ({ id, slug, name, url, image }: CategoryNode): CategoryCard => ({ key: String(id), url, name: <TwoLines slug={slug} text={name} />, icon: null, ...categoryLook(slug, image) });
const ownCard = ({ id, label, url, image, icon, tint }: Tile, i: number): CategoryCard => ({
  key: id,
  url,
  name: <TwoLines text={label} />,
  image,
  icon,
  background: tint ? tone(tint) : tileGradient('var(--color-tile-1)', tileTint(i + 1) ?? 'var(--color-tile-2)'),
});

/** Large cards of the main categories, or cards made by the owner. */
export function CategoryCards({ settings, data, align, lead }: SectionProps<'shop_by_category'>) {
  const cards = settings.source === 'custom' ? settings.tiles.map(ownCard) : (data.categories ?? []).map(catalogCard);
  if (!cards.length) return null;
  return (
    <>
      <Title heading={settings} align={align ?? 'center'} lead={lead} />
      <ul data-cols className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:gap-[7px] xl:grid-cols-[repeat(var(--xl),minmax(0,1fr))]" style={{ '--xl': Math.min(8, Math.max(4, cards.length)) } as CSSProperties}>
        {cards.map(({ key, url, name, image, icon, background }) => (
          <li key={key}>
            <SmartLink href={url} className="group flex h-full flex-col items-center rounded-2xl px-1 pt-1.5 pb-2.5 text-center 2xl:px-1.5 transition hover:-translate-y-0.5 hover:shadow-lift sm:min-h-[206px]" style={{ background }}>
              <span className="relative flex h-[88px] w-full max-w-[152px] items-center justify-center sm:h-[108px]">
                {image || !icon ? (
                  <MediaImage src={image} alt="" fill sizes="160px" className="object-contain transition-transform duration-300 group-hover:scale-[1.04]" />
                ) : (
                  <IconOf icon={icon} size={56} strokeWidth={1.5} className="text-brand-700" />
                )}
              </span>
              <span className="mt-1.5 flex flex-1 items-center text-[15px] leading-[calc(1.25rem*var(--fs,1))] font-bold tracking-[-0.01em] text-ink-950 xl:text-[12.5px] min-[1400px]:text-[13px] 2xl:text-[15px]">{name}</span>
              <span
                aria-hidden
                className="mt-1.5 hidden size-[34px] items-center justify-center rounded-full bg-surface text-ink-950 shadow-[0_2px_8px_rgb(76_29_149/0.22)] transition-colors group-hover:bg-brand-600 group-hover:text-on-brand sm:flex"
              >
                <ArrowRight size={18} />
              </span>
            </SmartLink>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Class, course and exam tiles behind three tabs. */
export function ShopByGoal({ settings, data, align, lead }: SectionProps<'shop_by_goal'>) {
  const groups: { type: TermType; label: ReactNode; terms: Term[] }[] = [
    { type: 'class' as const, label: <T k="goal.class" />, terms: settings.show_classes ? (data.classes ?? []) : [] },
    { type: 'course' as const, label: <T k="goal.course" />, terms: settings.show_courses ? (data.courses ?? []) : [] },
    { type: 'exam' as const, label: <T k="goal.exam" />, terms: settings.show_exams ? (data.exams ?? []) : [] },
  ].filter((group) => group.terms.length > 0);
  const first = groups[0];
  if (!first) return null;
  const centred = align !== 'left';
  return (
    <>
      <Title heading={settings} align={align ?? 'center'} lead={lead} />
      <Tabs key={groups.map(({ type }) => type).join()} defaultValue={first.type} className="mt-4">
        {groups.length > 1 && <TabList label="Shop by" tabs={groups.map(({ type, label }) => ({ value: type, label }))} className={cn(centred && 'justify-center')} />}
        {groups.map(({ type, terms }) => (
          <TabPanel key={type} value={type} className="mt-4">
            <ul data-cols className="grid auto-rows-fr grid-cols-3 gap-2.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7">
              {terms.map((term, i) => (
                <li key={term.id}>
                  <GoalTile term={term} at={i} />
                </li>
              ))}
            </ul>
          </TabPanel>
        ))}
      </Tabs>
    </>
  );
}

function GoalTile({ term, at }: { term: Term; at: number }) {
  const grade = /^class-(\d+)$/.exec(term.slug)?.[1];
  return (
    <SmartLink href={termUrl(term.type, term.slug)} className="group flex h-full min-h-16 items-center gap-3 rounded-xl border border-line bg-surface p-2.5 transition hover:border-brand-300 hover:shadow-card max-sm:flex-col max-sm:gap-1.5 max-sm:text-center">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] text-lg font-extrabold text-brand-700" style={{ background: tileTint(at) }}>
        {grade ?? <Icon slug={term.slug} name={term.icon} size={21} />}
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 text-[13px] leading-tight font-semibold text-ink-950 group-hover:text-brand-700 sm:text-sm">
          <TName slug={term.slug}>{term.name}</TName>
        </span>
        {term.product_count > 0 && <span className="text-xs text-ink-500 max-sm:hidden">{plural(term.product_count, 'product')}</span>}
      </span>
    </SmartLink>
  );
}
