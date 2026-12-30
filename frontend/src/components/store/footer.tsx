import { Check, Lock, Mail, MapPin, Phone, Smartphone } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { SiteBootstrap, SiteSettings } from '@/types/api';
import type { FooterColumn, FooterDesign } from '@/types/design';
import { Feature } from '@/components/providers/features';
import { Backdrop } from '@/components/ui/backdrop';
import { Icon, IconOf } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { isDark, paint, toned } from '@/lib/design/paint';
import { tone } from '@/lib/design/tones';
import { isOn, pathIsOn } from '@/lib/design/features';
import { T, TName, Tx } from '@/lib/i18n';
import { phoneHref, routes } from '@/lib/urls';
import { AppleIcon, PlayStoreIcon, SOCIALS } from './brand-icons';
import { CookieSettings } from './cookie-settings';
import { Copyright } from './copyright';
import { NewsletterForm } from './newsletter-form';

type Column<T extends FooterColumn['type']> = Extract<FooterColumn, { type: T }>;

/** The design was drawn for these columns at 1536 px; every other set and width uses the tracks below. */
const DESIGNED_COLUMNS = 'about categories exams links links newsletter';
/** Links take the width of their words, the logo and the sign-up share the rest: all columns stay in one line. */
const TRACK: Partial<Record<FooterColumn['type'], string>> = { about: 'minmax(196px,1fr)', newsletter: 'minmax(230px,1.12fr)' };
const tracksOf = (columns: FooterColumn[]) => columns.map(({ type }) => TRACK[type] ?? 'fit-content(224px)').join(' ');
const EXAMS_SHOWN = 7;

const TRUST = toned('linear-gradient(90deg,#8a34be 0%,#6526a2 7%,#441e8a 28%,#451f8d 74%,#6c2cab 90%,#a342cb 100%)');
const TRUST_COLOURS = { color: toned('#451f8d'), from: toned('#6526a2'), to: toned('#6c2cab') };
const DARK = { color: 'var(--color-footer)', from: 'var(--color-footer)', to: tone('#1e0b4b') };
const GLOW = [
  ['520px 330px at 0% 100%', '#7a28c4', 85, 72],
  ['620px 330px at 100% 104%', '#a142ca', 95, 74],
  ['700px 420px at 100% 40%', '#542496', 45, 70],
]
  .map(([place, color, strength, end]) => `radial-gradient(ellipse ${place},color-mix(in srgb,${tone(String(color))} ${strength}%,transparent),transparent ${end}%)`)
  .join();
const BOTTOM = toned('linear-gradient(90deg,#1f1556,#0d103a 50%,#281a61)');

const SOFT_TEXT = 'text-(--ft)/90';

export function Footer({ site: { settings, categories, popular_exams: exams, design, features } }: { site: SiteBootstrap }) {
  const { footer } = design;
  const { background, accent } = footer;
  const isDesigned = background.type === 'color' && !background.color;
  const designedColumns = footer.columns.map(({ type }) => type).join(' ') === DESIGNED_COLUMNS;
  const social = isOn(features, 'social_links') ? settings.social : null;
  const apps = footer.apps.show && isOn(features, 'app_links') && (
    <Feature name="app_links" block>
      <Apps title={footer.apps.title} apps={settings.apps} />
    </Feature>
  );
  const appsAt = footer.columns.findLast(({ type }) => type === 'newsletter')?.id;
  const hasPayments = (footer.payments.show || footer.secure.show) && isOn(features, 'buying');
  const books = designedColumns && footer.columns.find((column) => column.type === 'about')?.image;
  const listed = footer.columns.filter(({ type }) => type !== 'newsletter');
  const tracks = {
    '--cols-md': `repeat(${Math.max(1, listed.filter(({ type }) => type !== 'about').length)},auto)`,
    '--cols-lg': tracksOf(listed),
    '--cols-xl': tracksOf(footer.columns),
  };

  const content = (column: FooterColumn, at: number): ReactNode => {
    const field = `columns.${at}`;
    switch (column.type) {
      case 'about':
        return <About key={column.id} column={column} field={field} hasBooksBelow={!!books} name={`${settings.store_name}: ${settings.tagline}`} />;
      case 'links':
        return <Links key={column.id} title={column.title} field={field} links={column.links.map((link, i) => ({ ...link, key: link.id, icon: link.icon && <IconOf icon={link.icon} size={18} />, label: <Tx field={`${field}.links.${i}.label`}>{link.label}</Tx> }))} />;
      case 'categories':
        return <Links key={column.id} title={column.title} field={field} links={categories.map((c) => ({ key: c.slug, url: c.url, icon: <Icon slug={c.slug} name={c.icon} size={18} />, label: <TName slug={c.slug}>{c.name}</TName> }))} />;
      case 'exams':
        return pathIsOn(features, routes.exams) && (
          <Links
            key={column.id}
            title={column.title}
            field={field}
            links={[...exams.slice(0, EXAMS_SHOWN), { slug: 'other-exams', name: 'Other Competitive Exams', icon: null }].map((e) => ({
              key: e.slug,
              url: routes.exam(e.slug),
              icon: <Icon slug={e.slug} name={e.icon} size={18} />,
              label: <TName slug={e.slug}>{e.name}</TName>,
            }))}
          />
        );
      case 'newsletter':
        return (
          <Signup key={column.id} column={column} field={field} divider={designedColumns} social={column.show_social ? social : null} look={isDark(footer.text) ? 'light' : 'dark'}>
            {column.id === appsAt && apps}
          </Signup>
        );
    }
  };

  return (
    <footer
      data-edit="footer"
      className="relative isolate overflow-hidden text-(--ft)"
      style={{ background: paint(background, DARK), '--ft': background.type === 'image' ? footer.text : tone(footer.text), '--ft-accent': accent ?? undefined, ...tracks } as CSSProperties}
    >
      <Backdrop background={background} />
      {footer.trust.show && footer.trust.items.length > 0 && <TrustStrip trust={footer.trust} />}

      <div className="relative">
        {isDesigned && (
          <>
            <div aria-hidden className="absolute inset-0 -z-10" style={{ background: GLOW }} />
            <div aria-hidden className="pointer-events-none absolute right-0 bottom-0 -z-10 hidden mix-blend-screen [mask-composite:intersect] [mask-image:linear-gradient(to_right,transparent,black_50%),linear-gradient(to_top,transparent,black_22%),linear-gradient(to_bottom,transparent,black_18%)] 2xl:block">
              <MediaImage src="/images/footer/neon-book.webp" alt="" width={684} height={687} sizes="190px" className="h-auto w-[180px]" />
            </div>
          </>
        )}

        <div
          className={cn(
            'container-shell grid grid-cols-2 gap-x-6 gap-y-8 pt-7 pb-6 md:grid-cols-(--cols-md) md:gap-x-4 lg:grid-cols-(--cols-lg) lg:justify-between lg:pt-8 xl:grid-cols-(--cols-xl) xl:gap-x-[18px] xl:max-2xl:px-[var(--gutter,1.25rem)] 2xl:px-[calc(var(--gutter,1.5rem)+22px)]',
            designedColumns ? '2xl:grid-cols-[294px_236px_192px_188px_221px_1fr] 2xl:gap-x-0 2xl:pt-6' : '2xl:gap-x-8',
            designedColumns && hasPayments && '2xl:pb-0',
            books && hasPayments && 'xl:max-2xl:pb-14',
          )}
        >
          {footer.columns.map(content)}
          {!appsAt && apps && <div>{apps}</div>}
        </div>

        {hasPayments && (
          <div className={cn('relative container-shell xl:max-2xl:px-[var(--gutter,1.25rem)]', isDesigned && '2xl:pr-[196px]', designedColumns && '2xl:-mt-[46px] 2xl:pl-[230px]', books && 'xl:max-2xl:pl-[226px]')}>
            {books && <MediaImage src={books} alt="" width={736} height={393} sizes="180px" className="absolute bottom-3 left-3 hidden h-auto w-[180px] xl:max-2xl:block" />}
            <Payments payments={footer.payments} secure={footer.secure} />
          </div>
        )}
      </div>

      <div className={cn('relative border-t', isDesigned ? 'border-(--p-54408f,#54408f)' : 'border-(--ft)/20 bg-black/15')} style={isDesigned ? { background: BOTTOM } : undefined}>
        <div className={cn('container-shell flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-4 text-[13px] lg:min-h-[57px] lg:py-0 xl:max-2xl:px-[var(--gutter,1.25rem)] 2xl:px-[calc(var(--gutter,1.5rem)+20px)]', SOFT_TEXT)}>
          <p>
            <Copyright text={footer.copyright} legal={footer.legal} name={settings.store_name} />
            <CookieSettings className="ml-3 min-h-8 underline underline-offset-2 hover:text-(--ft)" />
          </p>
          {footer.contact.show && <Contact settings={settings} />}
        </div>
      </div>
      {/* Room for what stays at the bottom edge. */}
      <div aria-hidden className="h-[calc(var(--tabbar)+env(safe-area-inset-bottom)+var(--bar-h,0px))]" />
    </footer>
  );
}

function TrustStrip({ trust: { background, items } }: { trust: FooterDesign['trust'] }) {
  const isDesigned = background.type === 'gradient' && !background.from && !background.to;
  return (
    <div className="relative isolate border-b-2 border-(--p-5a4bb4,var(--p-5a4bb4,#5a4bb4))" style={{ background: isDesigned ? TRUST : paint(background, TRUST_COLOURS) }}>
      <Backdrop background={background} />
      <ul className="container-page grid grid-cols-2 gap-x-4 gap-y-4 py-4 md:grid-cols-3 xl:flex xl:h-[67px] xl:items-center xl:justify-between xl:py-0 xl:whitespace-nowrap 2xl:pr-7 2xl:pl-16">
        {items.map(({ id, icon, title, text }, i) => (
          <li key={id} className="flex items-center xl:contents">
            {i > 0 && <span aria-hidden className="hidden h-9 w-px bg-(--ft)/45 xl:block" />}
            <div className="flex items-center gap-3 2xl:gap-5">
              <IconOf icon={icon} strokeWidth={1.8} className="size-[34px] shrink-0 max-md:size-7 xl:max-2xl:size-7" />
              <p className={cn('text-[12.5px] leading-[1.2rem] xl:max-2xl:text-[11.5px]', SOFT_TEXT)}>
                <strong className="block text-[13px] font-bold text-(--ft) 2xl:text-[15px]">
                  <Tx field={`trust.items.${i}.title`}>{title}</Tx>
                </strong>
                <Tx field={`trust.items.${i}.text`}>{text}</Tx>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Heading = ({ field, children }: { field: string; children: string }) =>
  children && (
    <h2 className="text-[17px] leading-[calc(1.5rem*var(--hs))] font-bold text-(--ft) after:mt-1.5 after:block after:h-[3px] after:w-10 after:rounded-full after:bg-(--ft-accent,var(--color-footer-line))">
      <Tx field={`${field}.title`}>{children}</Tx>
    </h2>
  );

interface AboutProps {
  column: Column<'about'>;
  field: string;
  name: string;
  /** Below 1536 px the picture stands beside the payment methods instead. */
  hasBooksBelow: boolean;
}

function About({ column: { logo, text, points, image }, field, name, hasBooksBelow }: AboutProps) {
  return (
    <div className="col-span-full md:max-lg:grid md:max-lg:grid-cols-[1fr_auto] md:max-lg:items-center md:max-lg:gap-x-12 lg:col-span-1">
      <div>
        <MediaImage src={logo} alt={name} width={234} height={48} className="h-12 w-auto max-w-full object-contain object-left 2xl:h-[51px]" />
        {text && (
          <p className={cn('mt-4 max-w-md text-[13px] leading-[1.15rem] lg:text-[12.5px] lg:leading-[1.05rem] 2xl:max-w-[290px]', SOFT_TEXT)}>
            <Tx field={`${field}.text`}>{text}</Tx>
          </p>
        )}
      </div>
      <ul className="mt-3 space-y-1.5 md:max-lg:mt-0 2xl:pl-1.5">
        {points.map((point, i) => (
          <li key={i} className="flex items-start gap-2.5 text-[13px] leading-4 text-(--ft)/95 lg:max-2xl:gap-2 lg:max-2xl:text-[12px]">
            <span className="flex size-4 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-(--ft-accent,var(--p-d884ff,#d884ff)) to-(--ft-accent,var(--p-9b45e0,#9b45e0)) text-white">
              <Check size={11} strokeWidth={3.5} aria-hidden />
            </span>
            <Tx field={`${field}.points.${i}`}>{point}</Tx>
          </li>
        ))}
      </ul>
      {image && <MediaImage src={image} alt="" width={736} height={393} sizes="200px" className={cn('mt-2 -ml-3.5 hidden h-auto w-[186px]', hasBooksBelow ? '2xl:block' : 'xl:block')} />}
    </div>
  );
}

function Links({ title, field, links }: { title: string; field: string; links: { key: string; url: string; icon: ReactNode; label: ReactNode }[] }) {
  return (
    <nav aria-label={title || undefined}>
      <Heading field={field}>{title}</Heading>
      <ul className="mt-2.5">
        {links.map(({ key, url, icon, label }) => (
          <li key={key}>
            <SmartLink href={url} prefetch={false} className={cn('flex min-h-10 items-center gap-3 text-[13px] leading-tight transition-colors hover:text-(--ft-accent,var(--p-c4a7fb,#c4a7fb)) md:gap-2.5 md:text-[12.5px] lg:min-h-[27px] lg:gap-2 2xl:gap-3 2xl:text-[12.75px]', SOFT_TEXT)}>
              {icon && <span className="shrink-0 text-(--ft) lg:max-2xl:[&>*]:size-4">{icon}</span>}
              {label}
            </SmartLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface SignupProps {
  column: Column<'newsletter'>;
  field: string;
  divider: boolean;
  social: SiteSettings['social'] | null;
  look: 'dark' | 'light';
  children: ReactNode;
}

function Signup({ column: { title, text, button }, field, divider, social, look, children }: SignupProps) {
  return (
    <div
      className={cn(
        'col-span-full self-start md:max-xl:order-last md:max-xl:grid md:max-xl:grid-cols-[1fr_auto] md:max-xl:items-center md:max-xl:gap-x-10 md:max-xl:rounded-2xl md:max-xl:border md:max-xl:border-(--ft)/15 md:max-xl:bg-(--ft)/5 md:max-xl:p-5 xl:col-span-1',
        divider && '2xl:border-l 2xl:border-(--p-615e96,#615e96) 2xl:pl-8',
      )}
    >
      <Feature name="newsletter">
        <div>
          <Heading field={field}>{title}</Heading>
          {text && (
            <p className={cn('mt-2.5 max-w-lg text-[13px] leading-[1.05rem] 2xl:mt-1', SOFT_TEXT)}>
              <Tx field={`${field}.text`}>{text}</Tx>
            </p>
          )}
          <div className="mt-3 max-w-md">
            <NewsletterForm source="footer" button={button} look={look} />
          </div>
        </div>
      </Feature>
      <div className="space-y-4 max-md:mt-4 xl:mt-4">
        {children && <div>{children}</div>}
        {social && (
          <Feature name="social_links" block>
            <h3 className="text-sm font-bold text-(--ft)">
              <T k="footer.follow" />
            </h3>
            <Socials social={social} />
          </Feature>
        )}
      </div>
    </div>
  );
}

function Apps({ title, apps }: { title: string; apps: SiteSettings['apps'] }) {
  return (
    <>
      <h3 id="get-app" className="flex items-center gap-2 text-sm font-bold text-(--ft)">
        <Smartphone size={17} aria-hidden />
        <Tx field="apps.title">{title}</Tx>
      </h3>
      <div className="mt-2 flex flex-wrap gap-3 xl:max-2xl:gap-2">
        <AppBadge url={apps.google_play} store="Google Play" icon={<PlayStoreIcon className="size-5" />} />
        <AppBadge url={apps.app_store} store="App Store" icon={<AppleIcon className="size-5" />} />
      </div>
    </>
  );
}

function AppBadge({ url, store, icon }: { url: string; store: string; icon: ReactNode }) {
  const classes = 'flex h-[42px] items-center gap-2 rounded-md border border-white/60 bg-black px-2.5 text-white transition-colors xl:h-9 xl:gap-1.5 xl:px-2';
  const content = (
    <>
      {icon}
      <span className="leading-none">
        <span className="block text-[9px]">{url ? store === 'App Store' ? 'Download on the' : 'Get it on' : <T k="common.comingSoon" />}</span>
        <span className="mt-0.5 block text-[15px] font-semibold xl:text-[12px] 2xl:text-[13px]">{store}</span>
      </span>
    </>
  );
  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className={cn(classes, 'hover:border-white')}>
      {content}
    </a>
  ) : (
    <span className={classes}>{content}</span>
  );
}

function Socials({ social }: { social: SiteSettings['social'] }) {
  return (
    <ul className="mt-2 flex gap-2.5">
      {SOCIALS.map(({ key, name, className, path }) => {
        const classes = cn('flex size-9 items-center justify-center rounded-full text-white xl:size-8 2xl:size-7', className);
        const glyph = (
          <svg viewBox="0 0 24 24" aria-hidden fill="currentColor" className="size-5 2xl:size-4">
            <path d={path} />
          </svg>
        );
        return (
          <li key={key}>
            {social[key] ? (
              <a href={social[key]} target="_blank" rel="noopener noreferrer" aria-label={name} className={cn(classes, 'transition-transform hover:scale-110')}>
                {glyph}
              </a>
            ) : (
              <span role="img" aria-label={`${name}: coming soon`} title={`${name}: coming soon`} className={classes}>
                {glyph}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Payments({ payments, secure }: Pick<FooterDesign, 'payments' | 'secure'>) {
  return (
    <div className="border-t border-transparent [border-image:linear-gradient(90deg,transparent,var(--p-7d78b8,#7d78b8)_6%,var(--p-7d78b8,#7d78b8)_92%,transparent)_1]">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4 py-4 xl:h-[70px] xl:flex-nowrap xl:py-0 2xl:pr-12 2xl:pl-5">
        {payments.show && (
          <>
            <p className="flex items-center gap-2 text-sm font-semibold whitespace-nowrap 2xl:mr-3">
              <Lock size={21} strokeWidth={1.8} aria-hidden />
              <Tx field="payments.title">{payments.title}</Tx>
            </p>
            <ul className="flex flex-wrap gap-2.5">
              {payments.images.map(({ id, image, label }) => (
                <li key={id}>
                  <MediaImage src={image} alt={label} width={342} height={152} sizes="80px" className="h-7 w-auto max-w-24 rounded-md" />
                </li>
              ))}
            </ul>
          </>
        )}
        {secure.show && (
          <ul className={cn('flex flex-wrap items-center gap-x-5 gap-y-3 xl:flex-nowrap xl:whitespace-nowrap 2xl:gap-x-4', payments.show && 'xl:ml-auto')}>
            {secure.items.flatMap(({ id, icon, title, text }, i) => [
              <li key={`${id}-line`} aria-hidden className={cn('hidden h-6 w-px bg-(--ft)/30 xl:block', i === 0 && !payments.show && 'xl:hidden')} />,
              <li key={id} className={cn('flex items-center gap-2.5 text-[12.5px] leading-[1.15rem]', SOFT_TEXT)}>
                <IconOf icon={icon} size={28} strokeWidth={1.7} />
                <span>
                  <strong className="block font-semibold text-(--ft)">
                    <Tx field={`secure.items.${i}.title`}>{title}</Tx>
                  </strong>
                  <Tx field={`secure.items.${i}.text`}>{text}</Tx>
                </span>
              </li>,
            ])}
          </ul>
        )}
      </div>
    </div>
  );
}

function Contact({ settings: s }: { settings: SiteSettings }) {
  const place = [s.address.city, s.address.state].filter(Boolean).join(', ') || s.address.country;
  const divider = <li aria-hidden className="h-4 w-px bg-(--ft)/50 max-md:hidden" />;
  return (
    <ul className="flex flex-wrap items-center gap-x-6 gap-y-1 2xl:gap-x-8">
      <li className="flex items-center gap-2">
        <MapPin size={19} aria-hidden />
        {place}
      </li>
      {divider}
      <li>
        <a href={phoneHref(s.support_phone)} className="flex min-h-10 items-center gap-2 hover:text-(--ft)">
          <Phone size={18} aria-hidden />
          {s.support_phone}
        </a>
      </li>
      {divider}
      <li>
        <a href={`mailto:${s.support_email}`} className="flex min-h-10 items-center gap-2 hover:text-(--ft)">
          <Mail size={19} aria-hidden />
          {s.support_email}
        </a>
      </li>
    </ul>
  );
}
