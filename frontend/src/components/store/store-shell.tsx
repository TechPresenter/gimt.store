import type { ReactNode } from 'react';
import type { SiteBootstrap } from '@/types/api';
import { Feature } from '@/components/providers/features';
import { DEVICE_CLASS } from '@/lib/design/devices';
import { isOn } from '@/lib/design/features';
import { edgesCss } from '@/lib/design/layout';
import { designTokens, fillLinks } from '@/lib/design/text';
import { themeOutput } from '@/lib/design/theme';
import { tabsOf } from '@/lib/floating';
import { T, TokensProvider } from '@/lib/i18n';
import { buildMenu } from '@/lib/menu';
import { BottomTabs } from './bottom-tabs';
import { CartStyle } from './cart-button';
import { CustomCss } from './custom-css';
import { Footer } from './footer';
import { Header } from './header';
import { MiniCart } from './mini-cart';
import { TopBar } from './top-bar';

interface StoreShellProps {
  site: SiteBootstrap;
  /** Announcement bars above everything, and at the end of the page. */
  above?: ReactNode;
  below?: ReactNode;
  /** Buttons and windows on top of the page. */
  floating?: ReactNode;
  children: ReactNode;
}

/**
 * Theme, header and footer around every page. Like all parts that follow the design document it has no hooks and no server-only
 * imports: the shop renders it on the server, the preview of the visual editor in the browser.
 */
export function StoreShell({ site, above, below, floating, children }: StoreShellProps) {
  const tokens = designTokens(site.settings);
  const design = fillLinks(site.design, tokens);
  const filled = { ...site, design };
  const { sticky } = design.floating;
  const { css, attributes } = themeOutput(design.theme);
  const styles = css + edgesCss(sticky, design.theme.layout.header);
  return (
    <TokensProvider tokens={tokens} canChoose={isOn(site.features, 'language_menu')}>
      {styles && <style dangerouslySetInnerHTML={{ __html: styles }} />}
      <div {...attributes} className="contents">
        <a href="#main" className="sr-only z-50 rounded-b-lg bg-surface px-4 py-3 font-semibold text-brand-700 focus:not-sr-only focus:fixed focus:top-0 focus:left-4">
          <T k="header.skip" />
        </a>
        {above}
        <TopBar topbar={design.header.topbar} hasGst={site.settings.gst_registered} />
        <Header header={design.header} layout={design.theme.layout.header} sticky={sticky.header} menu={buildMenu(filled)} storeName={site.settings.store_name} tagline={site.settings.tagline} />
        <main id="main" tabIndex={-1} className="min-h-[60vh] outline-none">
          <CartStyle cart={design.theme.cart} onCard={design.theme.card.button}>
            {children}
          </CartStyle>
        </main>
        {below}
        <Footer site={filled} />
        {sticky.tabs.show !== 'none' && sticky.tabs.items.length > 0 && <BottomTabs tabs={tabsOf(sticky.tabs.items)} className={DEVICE_CLASS[sticky.tabs.show]} />}
        <Feature name="mini_cart">
          <MiniCart hasGst={site.settings.gst_registered} />
        </Feature>
        {floating}
      </div>
      <CustomCss css={design.css} />
    </TokensProvider>
  );
}
