import { CircleCheck, CirclePlay, NotebookText } from 'lucide-react';
import type { ReactNode } from 'react';
import type { BannerItem } from '@/types/design';
import { Backdrop } from '@/components/ui/backdrop';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { isLive, paint } from '@/lib/design/paint';
import { Tx } from '@/lib/i18n';
import { BannerCta, Crown, Sparks } from './banner-parts';
import { artworkOf, HERO_LOOKS, WIDE_EXAM, type Picture } from './looks';
import type { SectionProps } from './parts';
import { BannerTitle } from './text';

const icon = (name: string) => <MediaImage src={`/images/icons/${name}.webp`} alt="" width={32} height={32} className="size-[1.9em] object-contain" />;
const BULLET_ICONS: [RegExp, ReactNode][] = [
  [/best|top/i, icon('trophy')],
  [/expert|recommend/i, icon('target')],
  [/practice|mock|test/i, <CirclePlay key="play" aria-hidden className="size-[1.9em] text-(--p-a21caf,#a21caf)" />],
  [/edition|updated|latest/i, <NotebookText key="book" aria-hidden className="size-[1.8em] text-(--p-3730a3,#3730a3)" />],
];
const bulletIcon = (text: string) => BULLET_ICONS.find(([pattern]) => pattern.test(text))?.[1] ?? <CircleCheck aria-hidden className="size-[1.8em] text-brand-700" />;

const STUDENT: Picture = { src: '/images/exam/student-thumbs-up.webp', width: 1062, height: 814 };
const PARLIAMENT: Picture = { src: '/images/exam/parliament.webp', width: 570, height: 612 };

/** One wide banner. The person stands in front of it, so the head rises above its edge. One em is 16 px at the design width. */
export function WideBanner({ settings: { banner }, lead }: SectionProps<'exam_banner'>) {
  if (!isLive(banner)) return null;
  const { background, cta, look } = banner;
  const isExam = look === 'exam';
  const colours = isExam ? WIDE_EXAM : { wide: HERO_LOOKS[look].backdrop, phone: HERO_LOOKS[look].backdrop, designed: HERO_LOOKS[look].designed };
  const person = artworkOf(banner.image, isExam ? STUDENT : HERO_LOOKS[look].centre, background, { width: 1000, height: 800 });
  const edge = artworkOf(banner.side_image, isExam ? PARLIAMENT : null, background, { width: 600, height: 600 });
  const isDesigned = isExam && person === STUDENT;
  const Heading = lead ? 'h1' : 'h2';
  return (
    <div className="relative mx-3 [font-size:14px] sm:h-[15.7em] xl:[font-size:clamp(13px,1.0417vw,16px)] 2xl:mx-0" style={{ color: banner.text_color ?? '#ffffff' }}>
      <div aria-hidden className="absolute inset-0 isolate overflow-hidden rounded-2xl">
        {background ? (
          <div className="absolute inset-0 isolate" style={{ background: paint(background, colours.designed) }}>
            <Backdrop background={background} />
          </div>
        ) : (
          <>
            <div className="absolute inset-0 sm:hidden" style={{ background: colours.phone }} />
            <div className="absolute inset-0 max-sm:hidden" style={{ background: colours.wide }} />
          </>
        )}
        {edge && <MediaImage src={edge.src} alt="" width={edge.width} height={edge.height} sizes="220px" className={cn('absolute right-0 bottom-0 h-[13em] w-auto max-w-none max-sm:opacity-60', edge === PARLIAMENT && '[mix-blend-mode:var(--art-blend,normal)]')} />}
      </div>

      <div className="relative px-5 pt-6 sm:absolute sm:inset-y-0 sm:left-0 sm:w-[26em] sm:px-0 sm:pt-[1.6em] sm:pl-[2em] lg:pl-[2.9em] 2xl:w-[30em] 2xl:pl-[4.9em]">
        <Heading data-field="settings.banner.title" className="text-[2.2em] leading-[1.05] font-extrabold tracking-[-0.01em] sm:max-w-[9.6em] xl:text-[2.5em]" style={{ color: banner.title_color ?? '#ffffff' }}>
          <BannerTitle title={banner.title} highlight={banner.highlight} color={banner.highlight_color ?? undefined} />
        </Heading>
        {banner.subtitle && (
          <p className="mt-[0.5em] max-w-[18.4em] text-[1.15em] leading-[1.4] font-medium text-pretty xl:text-[1.28em]">
            <Tx field="settings.banner.subtitle">{banner.subtitle}</Tx>
          </p>
        )}
        {cta && (
          <BannerCta href={cta.url} tone="yellow" className="mt-[0.9em] h-[2.45em] rounded-full px-[1.55em] text-[1.08em]">
            <Tx field="settings.banner.cta.label">{cta.label}</Tx>
          </BannerCta>
        )}
      </div>

      <div className={cn('relative sm:pointer-events-none sm:absolute sm:inset-0 sm:h-auto', person ? 'h-[15.5em]' : 'h-6')}>
        {isDesigned && (
          <MediaImage
            src="/images/exam/book-stack.webp"
            alt=""
            width={894}
            height={656}
            sizes="300px"
            className="absolute bottom-[0.2em] h-[10.5em] w-auto max-w-none max-sm:left-1 sm:h-[13.6em] sm:max-lg:hidden lg:left-[27.5em] xl:left-[29.4em]"
          />
        )}
        {person && (
          <div className={cn('absolute bottom-0 h-[17em] w-[22.1em] max-sm:-right-1 sm:right-[0.5em] lg:right-auto', isDesigned ? 'lg:left-[43.5em] xl:left-[46em]' : 'lg:left-[36em] xl:left-[40em]')}>
            <MediaImage src={person.src} alt="" width={person.width} height={person.height} sizes="(min-width: 640px) 360px, 310px" preload={lead} className="h-full w-full object-contain object-bottom" />
            {isDesigned && (
              <>
                <Crown className="absolute top-[12%] left-[13.5%] w-[3.3em]" />
                <Sparks className="absolute top-[13%] left-[75.5%] w-[2.1em]" />
              </>
            )}
          </div>
        )}
      </div>

      {banner.bullets.length > 0 && (
        <ul className="relative flex flex-wrap gap-1.5 px-4 pb-5 [font-size:13px] text-ink-950 sm:hidden xl:absolute xl:top-[1.75em] xl:left-[70.1em] xl:flex xl:flex-col xl:flex-nowrap xl:items-start xl:gap-[0.65em] xl:p-0 xl:[font-size:1em]">
          {banner.bullets.slice(0, 4).map((bullet, i) => (
            <li key={i} className="flex h-[2.5em] items-center gap-[0.5em] rounded-full bg-[color-mix(in_srgb,var(--p-e9ddfb,#e9ddfb)_95%,transparent)] pr-[0.9em] pl-[0.6em] font-medium xl:gap-[1.4em] xl:pr-[1.6em] xl:pl-[1.4em]">
              {bulletIcon(bullet)}
              <span className="text-[0.92em]">
                <Tx field={`settings.banner.bullets.${i}`}>{bullet}</Tx>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
