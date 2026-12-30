'use client';

import { Component, createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SiteBootstrap, SiteSettings } from '@/types/api';
import type { DesignDoc, FloatingItem, FromPreview, PreviewPage, ResolvedSection, SectionData, ShowRules, ToPreview } from '@/types/design';
import { OffersTop } from '@/components/sections/offers-top';
import { PromoCards } from '@/components/sections/promo-cards';
import { SectionList, type Drawn } from '@/components/sections/section-list';
import { BarGroup } from '@/components/store/announcement-bars';
import { FloatingButtons } from '@/components/store/floating-buttons';
import { PopupView } from '@/components/store/popup-view';
import { StoreShell } from '@/components/store/store-shell';
import { useShown } from '@/components/store/use-shown';
import { Button } from '@/components/ui/button';
import { designTokens, fillLinks } from '@/lib/design/text';
import { barsAt, floatsOf, type BarPlace, type Float } from '@/lib/floating';
import { setOwnHindi } from '@/lib/i18n';
import { offersOf, resolver, sectionsOf, share } from './document';
import { EditLayer, type Selection } from './edit-layer';
import { SECTION_NAMES, WITH_DATA } from './names';

interface Shown {
  doc: DesignDoc;
  page: PreviewPage;
  data: Record<string, SectionData>;
}

const post = (message: FromPreview) => window.parent.postMessage(message, location.origin);

/** The shop drawn from the draft in the visual editor. The editor and this page only talk through messages, see types/design.ts. */
export function Preview({ site }: { site: SiteBootstrap }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [selection, setSelection] = useState<Selection>({ target: null, scroll: false });
  const [interactive, setInteractive] = useState(false);
  const [popup, setPopup] = useState<string | null>(null);
  const [alone, setAlone] = useState(false);

  useEffect(() => {
    if (window.parent === window) {
      const timer = setTimeout(() => setAlone(true));
      return () => clearTimeout(timer);
    }
    function onMessage({ origin, source, data: message }: MessageEvent<ToPreview | undefined>) {
      if (origin !== location.origin || source !== window.parent) return;
      switch (message?.type) {
        case 'design:doc': {
          const { doc, page, data } = message;
          return setShown((old) => share<Shown | null>(old, { doc, page, data }));
        }
        case 'design:select':
          return setSelection({ target: message.target, scroll: message.scroll });
        case 'design:replay':
          return replay(message.target);
        case 'design:popup':
          return setPopup(message.id);
        case 'design:interactive':
          return setInteractive(message.on);
      }
    }
    window.addEventListener('message', onMessage);
    post({ type: 'design:ready' });
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const words = shown?.doc.hi;
  useEffect(() => {
    if (words) setOwnHindi(words);
  }, [words]);

  if (alone) {
    return (
      <main className="mx-auto max-w-lg px-6 py-24 text-center">
        <h1 className="text-2xl">This page belongs to the visual editor</h1>
        <p className="mt-3 text-base">Open the editor to see your draft here while you change it.</p>
        <Button href="/admin/design" className="mt-6">
          Open the editor
        </Button>
      </main>
    );
  }
  if (!shown) return null;
  return (
    <>
      <Boundary retryOn={shown}>
        <Page {...shown} site={site} popup={popup} interactive={interactive} />
      </Boundary>
      <EditLayer doc={shown.doc} page={shown.page} selection={selection} interactive={interactive} onMessage={post} />
    </>
  );
}

interface PageProps extends Shown {
  site: SiteBootstrap;
  popup: string | null;
  interactive: boolean;
}

const ContentContext = createContext<ReactNode>(null);
const Content = () => use(ContentContext);

/** The header and the footer are drawn again only when they change, and so is every section: typing has to feel immediate. */
function Page({ doc, page, data, site, popup: popupId }: PageProps) {
  const { theme, header, footer, floating, popups, css, hi, offers } = doc;
  const tokens = useMemo(() => designTokens(site.settings), [site]);
  const resolve = useMemo(() => resolver(tokens), [tokens]);
  const drawn = useMemo<Drawn>(() => new WeakMap(), []);
  const shell = useMemo(() => {
    const { items, bars, sticky } = fillLinks(floating, tokens);
    const barsOf = (place: BarPlace) => <BarGroup key={place} bars={barsAt(bars, place).map(always)} place={place} />;
    const ready = floatsOf(items, site.settings);
    const floats = floatsOf(items, STAND_INS(site.settings)).map(always);
    return (
      <StoreShell
        site={{ ...site, design: { theme, header, footer, floating: { items, bars, sticky }, popups: [], css, hi } }}
        above={barsOf('top')}
        below={barsOf('end')}
        floating={
          <>
            {barsOf('bottom')}
            <Floats floats={floats} missing={items.filter(({ id, active }) => active && !ready.some((float) => float.id === id))} />
          </>
        }
      >
        <Content />
      </StoreShell>
    );
  }, [site, theme, header, footer, floating, css, hi, tokens]);
  const content =
    page === 'offers' ? (
      <>
        <OffersTop offers={offers} />
        <div className="container-page py-7">
          <div data-edit="offers">
            <PromoCards banners={fillLinks(offersOf(doc).banners, tokens)} columns={4} path="banners" />
          </div>
          <Note>Your coupons, deals and discounted products follow here. They come from Marketing in the admin menu.</Note>
        </div>
      </>
    ) : sectionsOf(doc, page).length === 0 ? (
      <Note>
        <strong className="block text-base text-ink-900">This page is still empty</strong>
        Add the first section from the list of sections, for example a picture banner or products.
      </Note>
    ) : (
      <SectionList
        sections={resolve(sectionsOf(doc, page), data)}
        motion={theme.motion}
        title="Page"
        drawn={drawn}
        empty={(section) => <EmptySection section={section} loading={WITH_DATA.has(section.type) && !data[section.id]} />}
      />
    );
  const popup = popups.find(({ id }) => id === popupId);
  const all = (
    <>
      {content}
      {popup && <PopupView key={popup.id} popup={popup} inPlace />}
    </>
  );
  return <ContentContext value={all}>{shell}</ContentContext>;
}

/** The preview shows every button and bar of the device, whatever its page, time and audience. */
const always = <T extends { rules: ShowRules }>(item: T): T => ({ ...item, rules: { devices: item.rules.devices, show_on: [], hide_on: [], audience: 'all', after_seconds: 0, after_percent: 0, hours: null, starts_at: null, ends_at: null } });

/** Numbers and links that are still missing in the settings, so that their buttons can be designed already. */
const STAND_INS = (settings: SiteSettings): SiteSettings => ({
  ...settings,
  whatsapp: settings.whatsapp || '910000000000',
  support_phone: settings.support_phone || '+910000000000',
  support_email: settings.support_email || 'mail@example.com',
  social: Object.values(settings.social).some(Boolean) ? settings.social : { youtube: '#', linkedin: '#', instagram: '#', facebook: '#', x: '#' },
});
const WAITS_FOR: Partial<Record<FloatingItem['kind'], string>> = { whatsapp: 'your WhatsApp number is in Settings, General', call: 'your phone number is in Settings', mail: 'your e-mail address is in Settings', social: 'the links to your social pages are in Settings', link: 'it has a link', group: 'it has buttons to open' };

function Floats({ floats, missing }: { floats: Float[]; missing: FloatingItem[] }) {
  const now = useShown(floats);
  return (
    <>
      {now && <FloatingButtons floats={now.items} device={now.device} isStill />}
      {missing.length > 0 && (
        <div className="fixed top-[calc(var(--head)+1rem)] left-1/2 z-30 w-max max-w-[min(30rem,90vw)] -translate-x-1/2 space-y-1 rounded-xl border-2 border-dashed border-brand-300 bg-surface px-4 py-2.5 text-center text-[13px] shadow-pop">
          {missing.map(({ id, name, kind }) => (
            <p key={id} data-edit={`floating:${id}`}>
              Visitors see &ldquo;{name}&rdquo; as soon as {WAITS_FOR[kind]}.
            </p>
          ))}
        </div>
      )}
    </>
  );
}

const Note = ({ children }: { children: ReactNode }) => <p className="mx-auto my-4 max-w-3xl rounded-xl border-2 border-dashed border-brand-200 bg-brand-50/60 px-5 py-6 text-center text-sm text-ink-600">{children}</p>;

function EmptySection({ section: { type }, loading }: { section: ResolvedSection; loading: boolean }) {
  if (loading) return <div role="status" aria-label="Loading" className="skeleton h-44 rounded-2xl" />;
  const why = type === 'recently_viewed' ? 'Visitors see the products they opened before. New visitors do not see this section.' : 'There is nothing to show here yet, so visitors do not see this section. Click it to fill it.';
  return (
    <Note>
      <strong className="block text-base text-ink-900">{SECTION_NAMES[type]}</strong>
      {why}
    </Note>
  );
}

interface BoundaryProps {
  /** The next document gets a new chance. */
  retryOn: unknown;
  children: ReactNode;
}

/** A half-typed value must never leave the owner with an empty frame. */
class Boundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError = () => ({ failed: true });

  componentDidUpdate(before: BoundaryProps) {
    if (this.state.failed && before.retryOn !== this.props.retryOn) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-lg px-6 py-24 text-center text-base">
        This cannot be shown yet. Undo the last change or finish it, and the preview comes back.
      </div>
    );
  }
}

/** Hides a section or popup and lets it come in again. */
function replay(target: string) {
  if (target.startsWith('popup:')) {
    const panel = document.querySelector<HTMLElement>(`[data-edit="${CSS.escape(target)}"] [data-panel]`);
    const from = panel && getComputedStyle(panel).getPropertyValue('--panel-from').trim();
    panel?.animate([{ opacity: 0, transform: from || 'none' }, { opacity: 1, transform: 'none' }], { duration: 350, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
    return;
  }
  const scope = target.startsWith('section:') ? `[data-edit="${CSS.escape(target)}"] ` : '';
  const parts = [...document.querySelectorAll<HTMLElement>(`${scope}[data-reveal]`)];
  for (const part of parts) part.setAttribute('data-wait', '');
  // Reading the layout makes the browser start from the hidden state.
  void document.body.offsetHeight;
  requestAnimationFrame(() => requestAnimationFrame(() => parts.forEach((part) => part.removeAttribute('data-wait'))));
}
