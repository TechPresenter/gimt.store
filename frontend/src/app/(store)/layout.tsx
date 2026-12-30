import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { StoreProviders } from '@/components/providers/store-providers';
import { AnnouncementBars } from '@/components/store/announcement-bars';
import { ClarityTags } from '@/components/store/clarity-tags';
import { ClosedNote } from '@/components/store/closed-parts';
import { PlainSwitch } from '@/components/store/custom-css';
import { CustomScripts } from '@/components/store/custom-scripts';
import { Floating } from '@/components/store/floating';
import { RouteProgress } from '@/components/store/route-progress';
import { StoreShell } from '@/components/store/store-shell';
import { VisitCounter } from '@/components/store/visit-counter';
import { JsonLd } from '@/components/ui/json-ld';
import { apiGetOr } from '@/lib/api-server';
import { closedBarsScript, closedBarsStyle } from '@/lib/closed-bars';
import { groupsInUse } from '@/lib/consent';
import type { ActiveScript } from '@/lib/custom-scripts';
import { fontPreloads } from '@/lib/design/fonts';
import { designTokens, fillLinks } from '@/lib/design/text';
import { barColor } from '@/lib/design/theme';
import { liveLinks } from '@/lib/features';
import { barsAt, floatsOf, type BarPlace } from '@/lib/floating';
import { getStructuredData } from '@/lib/seo';
import { getSite } from '@/lib/site';

export async function generateViewport(): Promise<Viewport> {
  const { design } = await getSite();
  return { themeColor: barColor(design) };
}

export default async function StoreLayout({ children }: { children: ReactNode }) {
  const [found, structured, scripts] = await Promise.all([getSite(), getStructuredData(), apiGetOr<ActiveScript[]>('/scripts', [], { revalidate: 300, tags: ['site'] })]);
  const site = { ...found, design: liveLinks(found.design, found.features) };
  for (const file of fontPreloads(site.design.theme)) preload(file, { as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
  const { floating, popups } = fillLinks(site.design, designTokens(site.settings));
  const closable = floating.bars.filter((bar) => bar.closable);
  const bars = (place: BarPlace) => {
    const list = barsAt(floating.bars, place);
    return list.length > 0 && <AnnouncementBars bars={list} place={place} />;
  };
  const floats = floatsOf(floating.items, site.settings);
  const { analytics, counting } = site.settings;
  return (
    <StoreProviders analytics={analytics} consent={groupsInUse(analytics, scripts)} recognises={counting?.recognise_returning ?? false} features={site.features}>
      {closable.length > 0 && (
        <>
          <style dangerouslySetInnerHTML={{ __html: closedBarsStyle(closable) }} />
          <script dangerouslySetInnerHTML={{ __html: closedBarsScript(closable) }} />
        </>
      )}
      {structured && <JsonLd data={structured.organization} />}
      <RouteProgress />
      {counting && <VisitCounter counting={counting} />}
      {analytics.clarity_id && <ClarityTags />}
      {scripts.length > 0 && <CustomScripts scripts={scripts} />}
      <StoreShell
        site={site}
        above={
          <>
            {site.maintenance && <ClosedNote />}
            {bars('top')}
          </>
        }
        below={bars('end')}
        floating={
          <>
            {bars('bottom')}
            {(floats.length > 0 || popups.length > 0) && <Floating floats={floats} popups={popups} />}
          </>
        }
      >
        {children}
      </StoreShell>
      <PlainSwitch css={site.design.css} />
    </StoreProviders>
  );
}
