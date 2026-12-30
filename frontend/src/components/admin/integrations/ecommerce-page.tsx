'use client';

import { CreditCard, Mail, MessageCircle, RefreshCw, Search, ShoppingBag, Target } from 'lucide-react';
import { useState } from 'react';
import { TextField } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { number } from '@/lib/format';
import type { AdminSettings, CourierPartnerName } from '@/types/admin';
import { COMPANIES, courierState } from './couriers/state';
import { CopyText, LookOnly, Outside } from './parts';
import { NOT_CONNECTED, REFUSED, ServiceCard, ServiceForm, ServiceGrid, SWITCHED_OFF, WAITING, type ServiceState } from './service-card';
import { StatisticsOff } from './statistics-off';

type Integrations = AdminSettings['integrations'];

/** State of a service with keys of its own, what it means for the shop, and what else is good to know. */
type Told = [state: ServiceState, text: string, help?: string];
function paymentState({ configured, mode, is_saved, is_simulated, is_refused }: Integrations['cashfree']): Told {
  if (is_refused) return [REFUSED, 'Customers may not be able to pay online.', 'Cashfree did not accept the keys at the last check.'];
  if (configured) return mode === 'production' ? [{ tone: 'mint', label: 'Live' }, 'Customers pay online with real money.'] : [{ tone: 'amber', label: 'Test mode' }, 'No real money moves.'];
  if (is_saved) return [SWITCHED_OFF, 'Customers cannot pay online at the moment.'];
  if (is_simulated) return [NOT_CONNECTED, 'Payments are only simulated on this computer.', 'On your real website nobody can pay online without the keys.'];
  return [NOT_CONNECTED, 'Customers cannot pay online yet.'];
}
function whatsappState({ configured, is_saved, is_refused }: Integrations['whatsapp']): Told {
  if (is_refused) return [REFUSED, 'Messages may not arrive.', 'Snapkio did not accept the key at the last check.'];
  if (configured) return [{ tone: 'mint', label: 'Connected' }, 'Order updates for customers who agreed.'];
  if (is_saved) return [SWITCHED_OFF, 'No messages are sent at the moment.'];
  return [NOT_CONNECTED, 'Order updates for customers who want them.'];
}
function mailState({ driver, from, is_refused }: Integrations['mail']): Told {
  if (driver === 'log') return [{ tone: 'amber', label: 'To do' }, 'E-mails do not reach customers.', 'They are only written to a file on the server.'];
  if (is_refused) return [REFUSED, 'E-mails may not reach customers.', 'The e-mail server refused the last check.'];
  return [{ tone: 'mint', label: 'In use' }, `Sent from ${from}`];
}

export function EcommercePage() {
  const settings = useAdminData<AdminSettings>('/settings');
  return (
    <>
      <PageHeader title="E-commerce integrations" />
      <Loaded of={settings}>{(data) => <Services settings={data} onSaved={settings.setData} reload={settings.reload} />}</Loaded>
    </>
  );
}

function Services({ settings, onSaved, reload }: { settings: AdminSettings; onSaved: (settings: AdminSettings) => void; reload: () => void }) {
  const { can } = useAdmin();
  const { cashfree, mail, whatsapp, couriers, feed, analytics } = settings.integrations;
  const pixel = settings.analytics.meta_pixel_id;
  const [payState, payText, payHelp] = paymentState(cashfree);
  const [chatState, chatText, chatHelp] = whatsappState(whatsapp);
  const [postState, postText, postHelp] = mailState(mail);
  return (
    <div className="grid gap-7">
      <LookOnly />
      <ServiceGrid title="Orders and customers">
        <ServiceCard id="cashfree" icon={CreditCard} colors={['#4f46e5', '#818cf8']} name="Cashfree payment gateway" state={payState} text={payText} help={payHelp}>
          <Open href="/admin/settings/payments" isDone={cashfree.is_saved} name="Cashfree" />
        </ServiceCard>
        <ServiceCard id="whatsapp" icon={MessageCircle} colors={['#15803d', '#4ade80']} name="WhatsApp through Snapkio" state={chatState} text={chatText} help={chatHelp}>
          {can('marketing') && <Open href="/admin/whatsapp" isDone={whatsapp.is_saved} name="WhatsApp" />}
        </ServiceCard>
        <ServiceCard id="email" icon={Mail} colors={['#0369a1', '#38bdf8']} name="E-mail server" state={postState} text={postText} help={postHelp}>
          <Open href="/admin/settings/email" isDone={mail.driver !== 'log'} name="E-mail server" />
        </ServiceCard>
        <ProductSearch search={settings.integrations.search} reload={reload} />
      </ServiceGrid>
      <ServiceGrid title="Shipping partners">
        {(Object.keys(COMPANIES) as CourierPartnerName[]).map((name) => {
          const { label, icon, colors } = COMPANIES[name];
          const [state, text] = courierState(name, couriers[name]);
          return (
            <ServiceCard key={name} id={name} icon={icon} colors={colors} name={label} state={state} text={text}>
              <Open href={`/admin/shipping/partners?tab=${name}`} isDone={couriers[name].is_saved} name={label} />
            </ServiceCard>
          );
        })}
      </ServiceGrid>
      <ServiceGrid title="Catalogue and ads">
        <ServiceCard
          id="merchant"
          icon={ShoppingBag}
          colors={['#c2410c', '#fb923c']}
          name="Google Merchant Center"
          state={!feed.is_on ? SWITCHED_OFF : feed.is_public ? { tone: 'mint', label: 'List is ready' } : WAITING}
          text="Printed books and other items for Google Shopping."
          help={`The list has prices and stock and is always up to date.${feed.is_public ? '' : ' Google can read it as soon as the shop runs on its own domain; the address then changes by itself.'}`}
        >
          {feed.is_on ? (
            <div className="mt-auto grid gap-3 text-sm">
              <CopyText text={feed.url} label="Copy" />
              <p className="text-[13px] text-ink-500">
                In <Outside href="https://merchants.google.com/">Merchant Center</Outside> add a product source of the type “file” and enter this address as its link.
              </p>
            </div>
          ) : (
            <SwitchHint can={can('features')}>The product list for Google is switched off.</SwitchHint>
          )}
        </ServiceCard>
        <ServiceCard
          id="meta"
          icon={Target}
          colors={['#1d4ed8', '#60a5fa']}
          name="Meta Pixel"
          state={!pixel ? NOT_CONNECTED : analytics.is_on ? { tone: 'mint', label: 'In use' } : SWITCHED_OFF}
          text="Shows which ads on Facebook and Instagram bring orders."
          help="Visitors are only counted after they agree to cookies."
        >
          {!!pixel && !analytics.is_on && <StatisticsOff />}
          <ServiceForm savedMessage="Meta settings saved" initial={{ analytics: { meta_pixel_id: pixel }, verification: { facebook: settings.verification.facebook } }} onSaved={onSaved}>
            {(form) => (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <TextField form={form} name="analytics.meta_pixel_id" label="Pixel ID" inputMode="numeric" maxLength={30} placeholder="123456789012345" hint={<>From the <Outside href="https://business.facebook.com/events_manager2">Events Manager</Outside> of Meta.</>} />
                <TextField form={form} name="verification.facebook" label="Domain code" maxLength={120} hint="From the meta tag Meta gives you to confirm your domain, only the part inside content." />
              </div>
            )}
          </ServiceForm>
        </ServiceCard>
      </ServiceGrid>
    </div>
  );
}

const Open = ({ href, isDone, name }: { href: string; isDone: boolean; name: string }) => (
  <Button href={href} variant={isDone ? 'outline' : 'primary'} className="mt-auto self-start" aria-label={`${isDone ? 'Open' : 'Set up'} ${name}`}>
    {isDone ? 'Open' : 'Set up'}
  </Button>
);

const SwitchHint = ({ can, children }: { can: boolean; children: string }) => (
  <Alert
    className="mt-auto"
    action={
      can && (
        <Button size="sm" variant="outline" href="/admin/appearance/features">
          Open switches
        </Button>
      )
    }
  >
    {children}
  </Alert>
);

function ProductSearch({ search, reload }: { search: AdminSettings['integrations']['search']; reload: () => void }) {
  const canEdit = useAdmin().can('settings', 'edit');
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function rebuild() {
    setBusy(true);
    try {
      toast.success((await adminApi.post<{ message: string }>('/settings/search-reindex')).message);
      reload();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ServiceCard
      id="search"
      icon={Search}
      colors={['#7e22ce', '#c084fc']}
      name={search.driver === 'mysql' ? 'Built-in product search' : 'Meilisearch'}
      state={search.healthy ? { tone: 'mint', label: 'Works' } : { tone: 'rose', label: 'No answer' }}
      text={!search.healthy ? 'Customers see results from the slower built-in search.' : search.documents === null ? 'Customers can find your products.' : `Finds ${number(search.documents)} products.`}
      help={search.healthy ? 'Rebuild it if a product cannot be found.' : undefined}
    >
      {canEdit && (
        <Button variant="outline" className="mt-auto self-start" icon={<RefreshCw size={16} />} loading={busy} disabled={busy} onClick={() => void rebuild()}>
          Rebuild search
        </Button>
      )}
    </ServiceCard>
  );
}
