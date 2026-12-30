'use client';

import { ChartNoAxesCombined, Gauge, KeyRound, Map as MapIcon, MousePointerClick, Search, Send, Tags, WandSparkles } from 'lucide-react';
import { useState } from 'react';
import { TextField } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { AdminSettings } from '@/types/admin';
import type { SeoGoogle } from '@/types/seo';
import { BingCard } from '../seo/backlinks/bing-card';
import { ConnectionView } from '../seo/search/connection-view';
import { KeyPanel } from '../seo/speed/key-panel';
import { CopyText, LookOnly, Outside } from './parts';
import { Anchor, NOT_CONNECTED, REFUSED, ServiceCard, ServiceForm, ServiceGrid, ServiceTitle, SWITCHED_OFF, WAITING, type ServiceState } from './service-card';
import { StatisticsOff } from './statistics-off';

export function SeoIntegrationsPage() {
  const settings = useAdminData<AdminSettings>('/settings');
  return (
    <>
      <PageHeader title="SEO integrations" />
      <Loaded of={settings}>{(data) => <Services settings={data} onSaved={settings.setData} />}</Loaded>
    </>
  );
}

/** 32 letters and digits that nobody can guess. */
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');

function Services({ settings, onSaved }: { settings: AdminSettings; onSaved: (settings: AdminSettings) => void }) {
  const { can } = useAdmin();
  const google = useAdminData<SeoGoogle>(can('seo') ? '/seo/google' : null);
  const [isKeyOpen, setKeyOpen] = useState(false);
  const { analytics, verification, indexnow_key, integrations } = settings;
  const counted = (id: string): ServiceState => (!id ? NOT_CONNECTED : integrations.analytics.is_on ? { tone: 'mint', label: 'In use' } : SWITCHED_OFF);
  const isIdle = !integrations.analytics.is_on;
  const coded = (code: string): ServiceState => (code ? { tone: 'mint', label: 'Code is on the site' } : NOT_CONNECTED);
  const { connection, site } = google.data ?? {};
  const check = connection?.check;
  const hasKey = !!connection?.has_private_key && !!site;
  const isReady = hasKey && !!check?.ok;
  const { is_public } = integrations.feed;
  const saved: ServiceState = { tone: 'blue', label: 'Key is saved' };

  return (
    <div className="grid gap-7">
      <LookOnly />
      <ServiceGrid title="Visitor statistics" help="Visitors are only counted after they agree to cookies.">
        <ServiceCard id="ga4" icon={ChartNoAxesCombined} colors={['#c2410c', '#fbbf24']} name="Google Analytics 4" state={counted(analytics.ga4_id)} text="Where visitors come from and what they buy.">
          {isIdle && !!analytics.ga4_id && <StatisticsOff />}
          <ServiceForm savedMessage="Google Analytics saved" initial={{ analytics: { ga4_id: analytics.ga4_id } }} onSaved={onSaved}>
            {(form) => <TextField form={form} name="analytics.ga4_id" label="Measurement ID" maxLength={20} placeholder="G-XXXXXXXXXX" hint={<>In <Outside href="https://analytics.google.com/">Google Analytics</Outside> under Admin, Data streams.</>} />}
          </ServiceForm>
        </ServiceCard>
        <ServiceCard id="gtm" icon={Tags} colors={['#1d4ed8', '#38bdf8']} name="Google Tag Manager" state={counted(analytics.gtm_id)} text="For agencies that manage their own tags." help="Leave it empty if you only use Analytics, or visits may be counted twice.">
          {isIdle && !!analytics.gtm_id && <StatisticsOff />}
          <ServiceForm savedMessage="Tag Manager saved" initial={{ analytics: { gtm_id: analytics.gtm_id } }} onSaved={onSaved}>
            {(form) => <TextField form={form} name="analytics.gtm_id" label="Container ID" maxLength={20} placeholder="GTM-XXXXXXX" hint={<>In <Outside href="https://tagmanager.google.com/">Tag Manager</Outside> beside the name of your container.</>} />}
          </ServiceForm>
        </ServiceCard>
        <ServiceCard id="clarity" icon={MousePointerClick} colors={['#6d28d9', '#a78bfa']} name="Microsoft Clarity" state={counted(analytics.clarity_id)} text="Free recordings and heat maps of visits.">
          {isIdle && !!analytics.clarity_id && <StatisticsOff />}
          <ServiceForm savedMessage="Clarity saved" initial={{ analytics: { clarity_id: analytics.clarity_id } }} onSaved={onSaved} extra={() => can('analytics') && <Button variant="ghost" href="/admin/analytics/clarity?view=setup">Numbers in this panel</Button>}>
            {(form) => <TextField form={form} name="analytics.clarity_id" label="Project ID" maxLength={30} hint={<>The letters after “projects/view/” in the address of your project at <Outside href="https://clarity.microsoft.com/">clarity.microsoft.com</Outside>.</>} />}
          </ServiceForm>
        </ServiceCard>
        <ServiceCard
          id="pagespeed"
          icon={Gauge}
          colors={['#047857', '#34d399']}
          name="Google PageSpeed Insights"
          state={!connection ? null : connection.has_pagespeed_key ? saved : { tone: 'gray', label: 'No key' }}
          text="Measures how fast the shop loads."
          help="It works without a key as well, but then Google allows only a few tests."
        >
          {can('seo') && (
            <div className="mt-auto flex flex-wrap gap-2.5">
              <Button variant="outline" icon={<KeyRound size={16} />} onClick={() => setKeyOpen(true)}>
                Google key
              </Button>
              <Button variant="ghost" href="/admin/seo/speed">
                Speed tests
              </Button>
            </div>
          )}
        </ServiceCard>
      </ServiceGrid>

      <ServiceGrid title="Search engines">
        <ServiceCard id="google" icon={Search} colors={['#15803d', '#a3e635']} name="Google Search Console" state={!connection && can('seo') ? null : isReady ? { tone: 'mint', label: 'Connected' } : hasKey ? (check ? REFUSED : saved) : coded(verification.google)} text="Confirms that the shop is yours." help="With the connection further down this panel also shows the clicks and search terms.">
          <ServiceForm savedMessage="Google code saved" initial={{ verification: { google: verification.google } }} onSaved={onSaved} extra={() => can('seo') && <Button variant="ghost" href={isReady ? '/admin/seo/search' : '#connection'}>{isReady ? 'See the numbers' : hasKey ? 'Check the connection' : 'Connect'}</Button>}>
            {(form) => <TextField form={form} name="verification.google" label="Google code" maxLength={120} hint={<>From the HTML tag <Outside href="https://search.google.com/search-console">Search Console</Outside> gives you, only the part inside content.</>} />}
          </ServiceForm>
        </ServiceCard>
        <BingCard code={verification.bing} codeState={coded(verification.bing)} onSettings={onSaved} />
        <ServiceCard
          id="indexnow"
          icon={Send}
          colors={['#be185d', '#fb7185']}
          name="IndexNow"
          state={integrations.indexnow.configured ? { tone: 'mint', label: 'On' } : indexnow_key ? WAITING : { tone: 'gray', label: 'Off' }}
          text="Tells Bing, Yandex and others at once what is new. No account needed."
        >
          <ServiceForm
            savedMessage="IndexNow key saved"
            initial={{ indexnow_key }}
            onSaved={onSaved}
            extra={(form) => (
              <>
                {!form.values.indexnow_key && (
                  <Button variant="ghost" icon={<WandSparkles size={16} />} onClick={() => form.set('indexnow_key', newKey())}>
                    Make a key
                  </Button>
                )}
                {!!indexnow_key && can('seo') && (
                  <Button variant="ghost" href="/admin/seo/indexnow">
                    Sent pages
                  </Button>
                )}
              </>
            )}
          >
            {(form) => <TextField form={form} name="indexnow_key" label="IndexNow key" maxLength={128} autoComplete="off" spellCheck={false} hint="8 to 128 letters and digits of your choice." />}
          </ServiceForm>
        </ServiceCard>
        <ServiceCard id="sitemap" icon={MapIcon} colors={['#4338ca', '#818cf8']} name="Sitemap" state={is_public ? { tone: 'mint', label: 'Ready' } : WAITING} text="All pages of the shop, always up to date." help={`Enter this address in Search Console and Bing Webmaster Tools${is_public ? '' : ' once the shop runs on its own domain'}.`}>
          <div className="mt-auto grid gap-3">
            <CopyText text={new URL('/sitemap.xml', integrations.feed.url).href} label="Copy" />
            {can('seo') && (
              <Button variant="ghost" href="/admin/seo/files/sitemap" className="justify-self-start">
                What is in it
              </Button>
            )}
          </div>
        </ServiceCard>
      </ServiceGrid>

      {can('seo') && (
        <section>
          <Anchor id="connection">
            <ServiceTitle title="Clicks and search terms from Google" help="With this key the panel shows how often the shop was found and clicked, and sends the sitemap for you." />
            <Loaded of={google}>{(data) => <ConnectionView google={data} onChange={google.setData} reload={google.reload} />}</Loaded>
          </Anchor>
        </section>
      )}
      {isKeyOpen && <KeyPanel onClose={() => setKeyOpen(false)} onSaved={google.reload} />}
    </div>
  );
}
