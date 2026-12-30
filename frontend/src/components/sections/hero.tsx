import { Check, Headphones, Repeat, ShieldCheck, Sparkle, Truck, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { BannerItem } from '@/types/design';
import { Backdrop } from '@/components/ui/backdrop';
import { Carousel, SlideStack } from '@/components/ui/carousel';
import { IconOf } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { isDark, paint } from '@/lib/design/paint';
import { Tx } from '@/lib/i18n';
import { BannerCta, Crown, Sparks } from './banner-parts';
import { artworkOf, CHIP_TINTS, HERO_LOOKS } from './looks';
import { liveItems, type SectionProps } from './parts';
import { BannerTitle, TwoLines } from './text';

/** Height of a slide and the size of what stands on it, compared with the design. Larger text makes a slide higher: on phones the cards stand below it. */
const HEIGHTS = {
  compact: { scene: 0.87, slide: 'min-h-[400px] sm:min-h-[290px] lg:min-h-[250px]', text: 'pt-3' },
  designed: { scene: 1, slide: 'min-h-[452px] sm:min-h-[330px] lg:min-h-[288px]', text: 'pt-4 sm:pt-5' },
  tall: { scene: 1.3, slide: 'min-h-[560px] sm:min-h-[430px] lg:min-h-[400px]', text: 'pt-6 sm:pt-10 lg:pt-12' },
} as const;
type Height = keyof typeof HEIGHTS;

/** Large slides at the top of a page. All of them are in the server HTML; the first one holds the h1 and the largest picture. */
export function Hero({ settings, lead }: SectionProps<'hero'>) {
  const slides = liveItems(settings.slides);
  if (!slides.length) return null;
  const frame = {
    label: 'Highlights',
    autoplay: settings.autoplay_seconds > 0 ? settings.autoplay_seconds * 1000 : undefined,
    arrows: settings.show_arrows,
    arrowClass: 'sm:first-of-type:left-4 sm:last-of-type:right-4',
    dots: settings.show_dots,
    dotsClass: 'absolute bottom-1 left-2.5 z-10 sm:bottom-1.5 sm:left-1/2 sm:-translate-x-1/2 lg:left-[27%] lg:translate-x-0 xl:left-[34%] 2xl:bottom-3.5 2xl:left-[576px]',
    darkDots: slides.map(({ item }) => !!item.title_color && isDark(item.title_color)),
  };
  const content = slides.map(({ item, at }, i) => <Slide key={item.id} slide={item} at={at} first={i === 0} lead={lead} height={settings.height} floating={settings.float_chips} />);
  if (settings.transition === 'slide') {
    return (
      <Carousel {...frame} loop gap={0}>
        {content}
      </Carousel>
    );
  }
  return (
    <SlideStack {...frame} transition={settings.transition}>
      {content}
    </SlideStack>
  );
}

interface SlideProps {
  slide: BannerItem;
  /** Place in the document. */
  at: number;
  first: boolean;
  lead: boolean;
  height: Height;
  floating: boolean;
}

function Slide({ slide, at, first, lead, height, floating }: SlideProps) {
  const { background, title_color, text_color, highlight_color, cta, cta2 } = slide;
  const look = HERO_LOOKS[slide.look];
  const size = HEIGHTS[height];
  const Heading = first && lead ? 'h1' : 'h2';
  const centre = artworkOf(slide.image, look.centre, background, { width: 800, height: 640 });
  const side = artworkOf(slide.side_image, look.side, background, { width: 1000, height: 800 });
  const doodles = look.doodles && !slide.image;
  const field = (name: string) => `settings.slides.${at}.${name}`;
  return (
    <div
      data-scale
      className={cn('relative isolate h-full overflow-hidden', size.slide)}
      style={{ background: background ? paint(background, look.designed) : look.backdrop, '--scene': size.scene } as CSSProperties}
    >
      {background ? (
        <Backdrop background={background} preload={first} />
      ) : (
        <div aria-hidden className="absolute -right-[15%] -bottom-[8%] h-[75%] w-full opacity-80 sm:right-[8%] sm:bottom-[-20%] sm:h-[140%] sm:w-[55%] xl:right-[27%] xl:w-[42%]" style={{ background: look.glow }} />
      )}
      {side && (
        <MediaImage
          src={side.src}
          alt=""
          width={side.width}
          height={side.height}
          sizes="(min-width: 1280px) 520px, 1px"
          loading={first ? 'eager' : 'lazy'}
          className={cn('absolute right-0 bottom-0 h-full w-auto max-w-none max-xl:hidden', side.src.includes('institution') && 'h-[92%]')}
        />
      )}
      <div className="absolute inset-x-0 bottom-0 mx-auto h-full max-w-(--shell,1536px)">
        {/* One em is 16 px at the design width, so the whole scene scales with its font size. */}
        <div className="absolute right-0 bottom-0 h-[18em] w-[58.5em] [font-size:calc(12.5px*var(--scene))] max-sm:-right-[29.6em] sm:[font-size:calc(14px*var(--scene))] sm:max-md:-right-[30.5em] md:max-lg:-right-[28em] lg:[font-size:calc(16px*var(--scene))] lg:max-xl:-right-[14em] xl:[font-size:calc(clamp(12.5px,(100vw-520px)*0.0171,16px)*var(--scene))]">
          <Chips slide={slide} at={at} from={0} places={LEFT} floating={floating} className="max-sm:absolute max-sm:top-[4.6em] max-sm:left-[calc(58.5em-100vw-29.6em+16px)] max-sm:flex max-sm:flex-col max-sm:items-start max-sm:gap-[0.65em] sm:max-xl:hidden" />
          {centre && (
            <div className={cn('absolute bottom-0 h-[17.65em]', doodles ? 'left-[9.3em] w-[20em]' : 'left-[8.6em] w-[21.5em]')}>
              <MediaImage
                src={centre.src}
                alt=""
                width={centre.width}
                height={centre.height}
                sizes="(min-width: 640px) 360px, 280px"
                preload={first}
                className={cn('absolute bottom-0 left-1/2 max-w-none -translate-x-1/2', doodles ? 'h-full w-auto' : 'max-h-[94%] w-full object-contain object-bottom')}
              />
              {doodles && (
                <>
                  <Crown className="absolute top-[4%] left-[17%] w-[2.15em]" />
                  <Sparks className="absolute top-[3.5%] left-[74%] w-[1.7em]" />
                </>
              )}
            </div>
          )}
          <Chips slide={slide} at={at} from={3} places={RIGHT} floating={floating} className="max-lg:hidden" />
        </div>
      </div>

      <div className="container-page relative" style={{ color: text_color ?? '#ffffff' }}>
        <div className={cn('w-fit pb-4 sm:pl-11 2xl:pl-[77px]', slide.chips.length > 0 && 'max-sm:pb-[calc(176px*var(--scene))]', size.text)}>
          {slide.eyebrow && (
            <p className="mb-1.5 inline-flex rounded-full border border-white/45 bg-white/25 px-3 text-white lg:mb-1">
              <span className="flex h-[23px] items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--p-3d3699,#3d3699)_85%,transparent)] px-2 text-[13px] font-semibold">
                <Sparkle size={14} fill="currentColor" aria-hidden className="text-[#f7a144]" />
                <Tx field={field('eyebrow')}>{slide.eyebrow}</Tx>
              </span>
            </p>
          )}
          <Heading
            data-field={field('title')}
            className="max-w-[calc(388px*var(--hs))] text-[31px] leading-[1.08] font-extrabold tracking-[-0.01em] sm:max-w-[calc(330px*var(--hs))] md:max-w-[calc(370px*var(--hs))] lg:max-w-[calc(410px*var(--hs))] lg:text-[37.8px] lg:leading-[calc(36.5px*var(--hs))]"
            style={{ color: title_color ?? '#ffffff' }}
          >
            <BannerTitle title={slide.title} highlight={slide.highlight} color={highlight_color ?? undefined} />
          </Heading>
          {slide.subtitle && (
            <p className="mt-2 text-[13px] leading-snug font-medium sm:max-w-[310px] sm:text-sm md:max-w-[420px] lg:mt-1 lg:text-base 2xl:max-w-[495px]">
              <Tx field={field('subtitle')}>{slide.subtitle}</Tx>
            </p>
          )}
          {slide.bullets.length > 0 && (
            <ul className="mt-3 hidden max-w-[300px] grid-cols-2 gap-x-4 gap-y-2 md:grid lg:mt-2.5 lg:flex lg:max-w-none lg:gap-x-3 lg:max-xl:[&>:nth-child(4)]:hidden 2xl:gap-x-[17px]">
              {slide.bullets.slice(0, 4).map((bullet, i) => (
                <Feature key={i} text={bullet} />
              ))}
            </ul>
          )}
          {(cta || cta2) && (
            <div className="mt-3.5 flex flex-wrap gap-2.5 lg:mt-[11px]">
              {cta && (
                <BannerCta href={cta.url} tone="yellow" className="h-10 rounded-xl px-7 text-base lg:h-9 lg:text-[17px]">
                  <Tx field={field('cta.label')}>{cta.label}</Tx>
                </BannerCta>
              )}
              {cta2 && (
                <BannerCta href={cta2.url} tone="clear" className="h-10 rounded-xl px-5 text-base lg:h-9 lg:text-[15px]">
                  <Tx field={field('cta2.label')}>{cta2.label}</Tx>
                </BannerCta>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const FEATURE_ICONS: [RegExp, LucideIcon][] = [
  [/deliver|shipping/i, Truck],
  [/genuine|original|secure/i, ShieldCheck],
  [/return|exchange/i, Repeat],
  [/support|help/i, Headphones],
];

function Feature({ text }: { text: string }) {
  const Icon = FEATURE_ICONS.find(([pattern]) => pattern.test(text))?.[1] ?? Check;
  return (
    <li className="flex items-center gap-2 text-xs leading-[calc(15px*var(--fs,1))] font-medium whitespace-nowrap">
      <Icon size={26} strokeWidth={1.6} aria-hidden className="shrink-0" />
      <span>
        <TwoLines text={text} />
      </span>
    </li>
  );
}

/** Where the six floating cards stand at the design width: left, top, tilt. */
const LEFT = [
  ['3.55em', '2.55em', '-4deg'],
  ['1.55em', '6.75em', '-4deg'],
  ['0em', '10.9em', '-4deg'],
] as const;
const RIGHT = [
  ['27.95em', '2.25em', '2deg'],
  ['29.65em', '6.5em', '3deg'],
  ['30.25em', '11em', '-1deg'],
] as const;

interface ChipsProps {
  slide: BannerItem;
  at: number;
  /** First of the three cards of this side. */
  from: 0 | 3;
  places: typeof LEFT | typeof RIGHT;
  floating: boolean;
  className: string;
}

function Chips({ slide, at, from, places, floating, className }: ChipsProps) {
  const chips = slide.chips.slice(from, from + 3);
  if (!chips.length) return null;
  return (
    <ul className={className}>
      {chips.map(({ id, label, text, url, icon, tint }, i) => {
        const [left, top, tilt] = places[i] ?? places[0];
        const [surface, square] = CHIP_TINTS[tint];
        const field = `settings.slides.${at}.chips.${from + i}`;
        return (
          <li
            key={id}
            className={cn('rotate-(--tilt) sm:absolute sm:top-(--top) sm:left-(--left)', floating && 'animate-float')}
            style={{ '--left': left, '--top': top, '--tilt': tilt, animationDelay: floating ? `${(from + i) * -0.8}s` : undefined } as CSSProperties}
          >
            <SmartLink
              href={url}
              className="flex h-[3.1em] items-center gap-[0.6em] rounded-[0.65em] pr-[0.65em] pl-[0.6em] text-ink-950 shadow-[0_6px_18px_rgb(30_11_75/0.22)] transition-transform duration-200 hover:-translate-y-0.5"
              style={{ background: surface }}
            >
              <span className="flex size-[2.1em] items-center justify-center rounded-[0.5em] text-white" style={{ background: square }}>
                <IconOf icon={icon} className="size-[1.35em]" />
              </span>
              <span className="whitespace-nowrap">
                <span className="block text-[0.88em] leading-[1.3] font-bold">
                  <Tx field={`${field}.label`}>{label}</Tx>
                </span>
                <span className="block text-[max(0.73em,10.5px)] leading-[1.3] font-medium">
                  <Tx field={`${field}.text`}>{text}</Tx>
                </span>
              </span>
            </SmartLink>
          </li>
        );
      })}
    </ul>
  );
}
