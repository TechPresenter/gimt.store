import type { CSSProperties, ReactElement, ReactNode } from 'react';
import type { Background, Entrance, ResolvedSection, SectionStyle, SectionType, ThemeDesign } from '@/types/design';
import { Backdrop } from '@/components/ui/backdrop';
import { cn } from '@/lib/cn';
import { DEVICE_CLASS } from '@/lib/design/devices';
import { deviceStyle, placesOf, type DeviceStyle } from '@/lib/design/section-devices';
import { isDark, isLive, paint, SOFT } from '@/lib/design/paint';
import { tone } from '@/lib/design/tones';
import { Brands } from './brands';
import { CategoryCards, CategoryStrip, ExamRow, ShopByGoal } from './category-sections';
import { BlogPosts, Buttons, CountdownSection, Faq, Features, ImageText, MarqueeText, Newsletter, RichText, Spacer, Stats } from './content-sections';
import { GallerySection } from './gallery-section';
import { Hero } from './hero';
import { ImageBanner } from './image-banner';
import type { SectionProps } from './parts';
import { Bestsellers, Products, RecentlyViewed } from './product-sections';
import { PromoCards } from './promo-cards';
import { Reveal } from './reveal';
import { TrioBanners } from './trio-banners';
import { Coupons, Reviews, Testimonials, TrustBar } from './trust-sections';
import { VideoSection } from './video-section';
import { WideBanner } from './wide-banner';

const PAGE = 'container-page';
const WIDE = 'mx-auto max-w-(--shell,1536px)';

interface Kind<T extends SectionType> {
  /** Called as a plain function, so that a section without content leaves no gap. */
  render: (props: SectionProps<T>) => ReactNode;
  /** Distance to the section above, as designed. */
  gap: string;
  /** Distance to the edges of an own background. */
  top?: string;
  bottom?: string;
  /** Width of the content; "" reaches both edges of the window. */
  box?: string;
  fullBox?: string;
}

const KINDS: { [T in SectionType]: Kind<T> } = {
  hero: { render: Hero, gap: 'mt-air-1.75', box: '', fullBox: '' },
  category_strip: { render: CategoryStrip, gap: 'mt-air-3.5' },
  promo_cards: { render: ({ settings }) => <PromoCards {...settings} />, gap: 'mt-air-6' },
  books_by_exam: { render: ExamRow, gap: 'mt-air-4' },
  bestsellers: { render: Bestsellers, gap: 'mt-air-4' },
  shop_by_category: { render: CategoryCards, gap: 'mt-air-5' },
  shop_by_goal: { render: ShopByGoal, gap: 'mt-air-9' },
  exam_banner: { render: WideBanner, gap: 'mt-air-7', top: 'pt-air-9', box: WIDE, fullBox: '' },
  products: { render: Products, gap: 'mt-air-7', top: 'pt-air-6', bottom: 'pb-air-6' },
  trio_banners: { render: TrioBanners, gap: 'mt-air-5', box: `${WIDE} px-(--gutter,1rem) md:px-[calc(var(--gutter,1.5rem)/2)] 2xl:px-[max(0px,calc(var(--gutter,1.5rem)-1.5rem))]` },
  brands: { render: Brands, gap: 'mt-air-8' },
  offers: { render: Coupons, gap: 'mt-air-9' },
  recently_viewed: { render: RecentlyViewed, gap: 'mt-air-8' },
  reviews: { render: Reviews, gap: 'mt-air-9' },
  trust_bar: { render: TrustBar, gap: 'mt-air-6', top: 'pt-air-5', bottom: 'pb-air-5' },
  image_banner: { render: ImageBanner, gap: 'mt-air-7', fullBox: '' },
  image_text: { render: ImageText, gap: 'mt-air-10', top: 'pt-air-9 md:pt-air-14', bottom: 'pb-air-9 md:pb-air-14' },
  rich_text: { render: RichText, gap: 'mt-air-9' },
  features: { render: Features, gap: 'mt-air-10' },
  stats: { render: Stats, gap: 'mt-air-10', top: 'pt-air-9', bottom: 'pb-air-9' },
  countdown: { render: CountdownSection, gap: 'mt-air-8' },
  video: { render: VideoSection, gap: 'mt-air-10' },
  gallery: { render: GallerySection, gap: 'mt-air-10' },
  testimonials: { render: Testimonials, gap: 'mt-air-10' },
  faq: { render: Faq, gap: 'mt-air-10' },
  newsletter: { render: Newsletter, gap: 'mt-air-10', top: 'pt-air-9', bottom: 'pb-air-9' },
  marquee: { render: MarqueeText, gap: 'mt-air-6', top: 'pt-air-3', bottom: 'pb-air-3', box: '', fullBox: '' },
  blog_posts: { render: BlogPosts, gap: 'mt-air-10' },
  buttons: { render: Buttons, gap: 'mt-air-8' },
  spacer: { render: Spacer, gap: '', top: '', bottom: '' },
};

/** Whether white text reads better on this background. Pictures are dark under their colour layer unless it is light or weak. */
function isDarkBackground({ type, color, from, to, overlay, overlay_opacity }: Background): boolean {
  if (type === 'color') return !!color && isDark(color);
  if (type === 'gradient') return !!from && !!to && isDark(from) && isDark(to);
  return type === 'image' && overlay_opacity >= 35 && (!overlay || isDark(overlay));
}

function sectionVars({ heading_color, text_color, padding_top, padding_bottom, margin_top, heading_scale, background }: SectionStyle, type: SectionType, band: boolean, own: DeviceStyle | null): CSSProperties {
  // The title of the bestsellers stands in a white card.
  const onDark = band && type !== 'bestsellers' && isDarkBackground(background);
  const heading = heading_color ? tone(heading_color) : onDark ? '#ffffff' : undefined;
  const text = text_color ? tone(text_color) : onDark ? 'rgb(255 255 255/0.88)' : undefined;
  return {
    background: band ? paint(background, SOFT) : undefined,
    '--sec-title': heading,
    '--sec-text': text,
    // Cards on a dark section stay light: only a colour the owner has chosen reaches the words on them.
    '--own-title': heading_color ? heading : undefined,
    '--own-text': text_color ? text : undefined,
    '--sec-link': onDark ? 'var(--color-sun-400)' : undefined,
    '--pt': padding_top === null ? undefined : `${padding_top}px`,
    '--pb': padding_bottom === null ? undefined : `${padding_bottom}px`,
    '--mt': margin_top === null ? undefined : `${margin_top}px`,
    '--hs-section': heading_scale === 100 || own ? undefined : heading_scale / 100,
    ...own?.vars,
  } as CSSProperties;
}

/** These sections are left out, title and all, while the shop has nothing for them. */
const NEEDS: Partial<Record<SectionType, 'exams' | 'products' | 'brands' | 'coupons' | 'reviews' | 'posts'>> = { books_by_exam: 'exams', products: 'products', brands: 'brands', offers: 'coupons', reviews: 'reviews', blog_posts: 'posts' };

function hasTitle({ type, settings, data }: ResolvedSection): boolean {
  if (type === 'hero') return settings.slides.some((slide) => isLive(slide));
  if (type === 'exam_banner') return isLive(settings.banner);
  // Only the browser knows whether there is something to show.
  if (type === 'recently_viewed') return false;
  if (type === 'bestsellers' && !Object.values(data.tabs ?? {}).some((products) => products.length)) return false;
  const needed = NEEDS[type];
  return 'title' in settings && !!settings.title && (!needed || !!data[needed]?.length);
}

/** Drawn sections by their data. */
export type Drawn = WeakMap<ResolvedSection, { state: string; element: ReactElement }>;

interface SectionListProps {
  sections: ResolvedSection[];
  motion: ThemeDesign['motion'];
  /** h1 for pages whose sections have no title. */
  title: string;
  /** Editor only: a note in the place of a section that has nothing to show yet. */
  empty?: (section: ResolvedSection) => ReactNode;
  /** Editor only: React leaves a section alone when it gets the same element again. */
  drawn?: Drawn;
}

/** The sections of the homepage or of a landing page, one below the other. */
export function SectionList({ sections, motion, title, empty, drawn }: SectionListProps) {
  const leadId = sections.find((section) => hasTitle(section) && section.devices === 'all')?.id;
  // Whether the section above reaches both edges of the window: between two of those there is no gap.
  let above = true;
  const places = placesOf(sections);
  const isMoved = !!places;
  const parts = sections.flatMap((section) => {
    const { id, type, style, devices } = section;
    const kind = KINDS[type] as Kind<SectionType> | undefined;
    if (!kind) return [];
    const band = style.background.type !== 'none' && type !== 'hero';
    const isFull = style.width === 'full';
    const box = isFull ? (kind.fullBox ?? 'w-full px-(--gutter,1rem) md:px-(--gutter,1.5rem)') : (kind.box ?? PAGE);
    const bleeds = band || box === '';
    const joined = above && bleeds && type !== 'hero';
    const entrance = entranceOf(style.entrance ?? motion.entrance, motion.level);
    const own = deviceStyle(style, places?.get(id));
    const state = `${id === leadId} ${joined} ${entrance} ${own?.vars['--o-t']} ${own?.vars['--o-p']}`;
    const known = drawn?.get(section);
    if (known?.state === state) {
      above = bleeds;
      return [known.element];
    }
    const props = { settings: section.settings, data: section.data, align: style.align, band, lead: id === leadId, full: isFull } as SectionProps<SectionType>;
    const content = kind.render(props) ?? empty?.(section);
    if (!content) return [];
    above = bleeds;
    const element = (
      <section
        key={id}
        id={id}
        data-edit={`section:${id}`}
        data-scale={style.heading_scale === 100 && !own ? undefined : ''}
        className={cn('relative isolate has-[>[data-inner]:empty]:hidden', style.margin_top === null ? !joined && kind.gap : 'mt-set', DEVICE_CLASS[devices], ...padding(kind, style, band), ...(own?.classes ?? []))}
        style={sectionVars(style, type, band, own)}
      >
        {band && <Backdrop background={style.background} />}
        <div data-inner data-reveal={entrance} className={box || undefined}>
          {content}
        </div>
      </section>
    );
    drawn?.set(section, { state, element });
    return [element];
  });
  return (
    <div className={cn('overflow-x-clip', !above && 'pb-8', isMoved && 'flex flex-col')}>
      {!leadId && <h1 className="sr-only">{title}</h1>}
      {parts}
      {motion.level !== 'none' && <Reveal sections={sections.map(({ id, style }) => `${id}:${style.entrance ?? ''}`).join()} />}
    </div>
  );
}

const entranceOf = (entrance: Entrance, level: ThemeDesign['motion']['level']) => (entrance === 'none' || level === 'none' ? undefined : entrance);

function padding({ top = 'pt-air-8', bottom = 'pb-air-8' }: Kind<SectionType>, { background, padding_top, padding_bottom }: SectionStyle, band: boolean): (string | false)[] {
  // A gradient that ends in the white of the page needs no distance below it.
  const fades = background.type === 'gradient' && background.angle === 180 && background.to?.slice(0, 7).toLowerCase() === '#ffffff';
  return [padding_top === null ? band && (fades ? 'pt-air-4' : top) : 'pt-set', padding_bottom === null ? band && (fades ? 'pb-air-1' : bottom) : 'pb-set'];
}
