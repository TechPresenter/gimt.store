import { ArrowRight, Check } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { BlogPostCard } from '@/types/api';
import { PostCard } from '@/components/content/post-card';
import { NewsletterForm } from '@/components/store/newsletter-form';
import { Accordion } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Html } from '@/components/ui/html';
import { IconOf } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { indianTime } from '@/lib/design/paint';
import { Tx } from '@/lib/i18n';
import { BigCountdown } from './big-countdown';
import { CountUp } from './count-up';
import { FaqData } from './faq-data';
import { Marquee } from './marquee';
import { Ctas, headingIcon, Title, type SectionProps } from './parts';

const BODY = 'text-(--sec-text,var(--color-ink-600))';

export function ImageText({ settings, align, lead }: SectionProps<'image_text'>) {
  const { title, subtitle, icon, text, image, image_side, bullets, cta, cta2 } = settings;
  const centred = align === 'center';
  const Heading = lead ? 'h1' : 'h2';
  return (
    <div className={cn('grid items-center gap-6 md:gap-10 lg:gap-16', image && 'md:grid-cols-2')}>
      {image && (
        <div className={cn('flex justify-center', image_side === 'right' && 'md:order-last')}>
          <MediaImage src={image} alt="" width={1200} height={900} sizes="(min-width: 768px) 50vw, 100vw" className="h-auto max-h-[460px] w-auto max-w-full rounded-2xl object-contain" />
        </div>
      )}
      <div data-al className={cn(centred && 'text-center', !image && centred && 'mx-auto max-w-3xl')}>
        {icon && <span data-al className={cn('mb-3 flex text-brand-600', centred && 'justify-center')}>{headingIcon(icon, 48, 48)}</span>}
        {subtitle && (
          <p className="mb-1.5 text-sm font-semibold text-(--sec-title,var(--color-brand-700))">
            <Tx field="settings.subtitle">{subtitle}</Tx>
          </p>
        )}
        {title && (
          <Heading className="text-2xl leading-tight font-extrabold text-(--sec-title,var(--color-ink-950)) sm:text-[32px]">
            <Tx field="settings.title">{title}</Tx>
          </Heading>
        )}
        {text && (
          <p className={cn('mt-3 text-[15px] leading-relaxed whitespace-pre-line sm:text-base', BODY)}>
            <Tx field="settings.text">{text}</Tx>
          </p>
        )}
        {bullets.length > 0 && (
          <ul data-al className={cn('mt-4 grid gap-2.5', centred ? 'justify-center text-left' : bullets.length > 3 && 'sm:grid-cols-2')}>
            {bullets.map((bullet, i) => (
              <li key={i} className={cn('flex items-start gap-3 text-[15px] leading-6 font-medium', 'text-(--sec-text,var(--color-ink-900))')}>
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-mint-soft text-mint-ink">
                  <Check size={13} strokeWidth={3.2} aria-hidden />
                </span>
                <Tx field={`settings.bullets.${i}`}>{bullet}</Tx>
              </li>
            ))}
          </ul>
        )}
        <Ctas cta={cta} cta2={cta2} center={centred} className="mt-6" />
      </div>
    </div>
  );
}

/** The HTML was cleaned by the server when it was saved. */
export function RichText({ settings: { html, max_width }, align }: SectionProps<'rich_text'>) {
  if (!html) return null;
  return <Html html={html} className={cn('prose mx-auto', align === 'center' && 'text-center', align === 'left' && 'ml-0')} style={{ maxWidth: max_width }} data-al />;
}

const FEATURE_GRID = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4', 6: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6' } as const;

export function Features({ settings, align, lead }: SectionProps<'features'>) {
  const { items, columns, style } = settings;
  if (!items.length) return null;
  const card = style === 'card';
  // Many small columns stand upright; wide cards put the icon beside the words.
  const upright = columns === 6 || !card;
  return (
    <>
      <Title heading={settings} align={align ?? 'center'} lead={lead} className="mb-5" />
      <ul data-cols className={cn('grid gap-3', !card && 'gap-y-7', FEATURE_GRID[columns])}>
        {items.map(({ id, icon, title, text, url }, i) => {
          const content = (
            <>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition-colors duration-200 group-hover:bg-brand-600 group-hover:text-on-brand">
                <IconOf icon={icon} size={24} strokeWidth={1.9} />
              </span>
              <span className="min-w-0">
                <h3 className={cn('text-base leading-snug', card ? 'text-ink-950' : 'text-(--sec-title,var(--color-ink-950))')}>
                  <Tx field={`settings.items.${i}.title`}>{title}</Tx>
                </h3>
                {text && (
                  <span className={cn('mt-1 block text-[13.5px] leading-relaxed', card ? 'text-ink-600' : BODY)}>
                    <Tx field={`settings.items.${i}.text`}>{text}</Tx>
                  </span>
                )}
              </span>
              {url && card && !upright && <ArrowRight size={17} aria-hidden className="ml-auto shrink-0 self-center text-brand-400 transition-transform group-hover:translate-x-0.5" />}
            </>
          );
          const classes = cn(
            'group flex h-full gap-4',
            upright ? 'flex-col items-center gap-3 text-center' : 'items-start',
            card && 'rounded-card border border-line bg-surface p-5 shadow-card transition duration-200',
            card && url && 'hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-lift',
          );
          return (
            <li key={id}>
              {url ? (
                <SmartLink href={url} className={classes}>
                  {content}
                </SmartLink>
              ) : (
                <div className={classes}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function Stats({ settings, align, lead }: SectionProps<'stats'>) {
  const { items, count_up } = settings;
  if (!items.length) return null;
  const hasIcons = items.some(({ icon }) => icon);
  return (
    <>
      <Title heading={settings} align={align ?? 'center'} lead={lead} className="mb-6" />
      <ul data-cols className="grid grid-cols-2 gap-x-4 gap-y-7 lg:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={{ '--n': items.length } as CSSProperties}>
        {items.map(({ id, value, label, icon }, i) => (
          <li key={id} className={cn('flex flex-col items-center border-(--sec-text,var(--color-line)) text-center lg:not-first:border-l', items.length % 2 === 1 && 'max-lg:last:col-span-2')}>
            {hasIcons && (
              <span className="mb-2 flex h-[30px] items-center">{icon && <IconOf icon={icon} size={30} strokeWidth={1.7} className="text-(--sec-title,var(--color-brand-600))" />}</span>
            )}
            <span className="text-[32px] leading-none font-extrabold tracking-[-0.02em] text-(--sec-title,var(--color-brand-700)) tabular-nums [font-family:var(--font-heading)] sm:text-[42px]" data-field={`settings.items.${i}.value`}>
              {count_up ? <CountUp value={value} /> : value}
            </span>
            <span className={cn('mt-2 text-sm font-medium sm:text-[15px]', BODY)}>
              <Tx field={`settings.items.${i}.label`}>{label}</Tx>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function CountdownSection({ settings, align, band, lead }: SectionProps<'countdown'>) {
  const { ends_at, cta, hide_when_over } = settings;
  if (!ends_at) return null;
  const centred = align !== 'left';
  return (
    <BigCountdown to={indianTime(ends_at).toISOString()} hideWhenOver={hide_when_over} className={cn(!band && 'rounded-2xl bg-brand-50 px-5 py-7', centred ? 'flex-col text-center' : 'max-lg:flex-col max-lg:text-center lg:justify-between')}>
      <Title heading={settings} align={centred ? 'center' : 'left'} lead={lead} />
      <Ctas cta={cta} band={band} center />
    </BigCountdown>
  );
}

export function Faq({ settings, align, lead }: SectionProps<'faq'>) {
  const { items } = settings;
  if (!items.length) return null;
  return (
    <div className="mx-auto max-w-4xl">
      <Title heading={settings} align={align ?? 'center'} lead={lead} className="mb-5" />
      <Accordion
        items={items.map(({ question, answer }, i) => ({
          title: <Tx field={`settings.items.${i}.question`}>{question}</Tx>,
          content: (
            <p className="leading-relaxed whitespace-pre-line">
              <Tx field={`settings.items.${i}.answer`}>{answer}</Tx>
            </p>
          ),
        }))}
      />
      <FaqData items={items} />
    </div>
  );
}

export function Newsletter({ settings, align, lead }: SectionProps<'newsletter'>) {
  const centred = align !== 'left';
  return (
    <div data-al="stack" className={cn('flex gap-5', centred ? 'flex-col items-center text-center' : 'flex-col lg:flex-row lg:items-center lg:justify-between lg:gap-12')}>
      <Title heading={settings} align={centred ? 'center' : 'left'} lead={lead} />
      <div className="w-full max-w-xl lg:shrink-0">
        <NewsletterForm source="homepage" look="light" button={settings.button} successText={settings.success_text} />
      </div>
    </div>
  );
}

export function MarqueeText({ settings: { items, seconds } }: SectionProps<'marquee'>) {
  if (!items.length) return null;
  const round = Math.max(1, Math.ceil(8 / items.length));
  // A few messages repeat, so that they fill the line without wide gaps.
  const line = Array.from({ length: round }, () => items).flat();
  return (
    <Marquee label="News" seconds={seconds * Math.max(1, round / 2)}>
      {line.map(({ id, icon, text, url }, i) => {
        const at = i % items.length;
        const content = (
          <>
            {icon && <IconOf icon={icon} size={19} className="shrink-0 text-(--sec-title,var(--color-brand-600))" />}
            <Tx field={`settings.items.${at}.text`}>{text}</Tx>
          </>
        );
        const classes = 'flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap text-(--sec-text,var(--color-ink-900))';
        return (
          <li key={`${id}-${i}`} aria-hidden={i >= items.length || undefined}>
            {url ? (
              <SmartLink href={url} tabIndex={i >= items.length ? -1 : undefined} className={cn(classes, 'hover:underline')}>
                {content}
              </SmartLink>
            ) : (
              <span className={classes}>{content}</span>
            )}
          </li>
        );
      })}
    </Marquee>
  );
}

export function BlogPosts({ settings, data, align, lead }: SectionProps<'blog_posts'>) {
  const posts: BlogPostCard[] = data.posts ?? [];
  if (!posts.length) return null;
  return (
    <>
      <Title heading={settings} align={align ?? 'left'} lead={lead} viewAll={settings.view_all} className="mb-4" />
      <ul data-cols className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {posts.map((post) => (
          <li key={post.slug}>
            <PostCard post={post} />
          </li>
        ))}
      </ul>
    </>
  );
}

const BUTTONS = { primary: 'primary', secondary: 'yellow', outline: 'outline' } as const;

export function Buttons({ settings: { buttons }, align }: SectionProps<'buttons'>) {
  if (!buttons.length) return null;
  return (
    <ul data-al className={cn('flex flex-wrap gap-3', align === 'center' && 'justify-center')}>
      {buttons.map(({ id, label, url, style }, i) => (
        <li key={id}>
          <Button href={url} size="lg" variant={BUTTONS[style]}>
            <Tx field={`settings.buttons.${i}.label`}>{label}</Tx>
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function Spacer({ settings: { height, line } }: SectionProps<'spacer'>) {
  return (
    <div className="flex h-[calc(var(--height)*0.7)] items-center md:h-(--height)" style={{ '--height': `${height}px` } as CSSProperties}>
      {line && <hr className="w-full border-line" />}
    </div>
  );
}
