'use client';

import { TrendingDown } from 'lucide-react';
import { useState } from 'react';
import { FormLayout } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Loaded } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Card, CardHeader } from '@/components/ui/card';
import { timeAgo } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { inr, number, plural } from '@/lib/format';
import type { PaymentSettings } from '@/types/admin';
import { Facts } from '../../ops/shared';
import { checkSaved, ConnectionPill, Guide, Outside, WebhookCard } from '../parts';
import { CashfreeForm } from './cashfree-form';
import { CodForm } from './cod-form';

export function PaymentsPage() {
  const payments = useAdminData<PaymentSettings>('/settings/payments');
  return (
    <>
      <PageHeader title="Payment gateway" badge={payments.data && <ConnectionPill connection={payments.data.connection} />} />
      <Loaded of={payments}>{(data) => <Content data={data} onSaved={payments.setData} onChange={payments.reload} />}</Loaded>
    </>
  );
}

const EVENTS: Record<string, string> = {
  PAYMENT_SUCCESS_WEBHOOK: 'Payment successful',
  PAYMENT_FAILED_WEBHOOK: 'Payment failed',
  PAYMENT_USER_DROPPED_WEBHOOK: 'Customer left the payment page',
  REFUND_STATUS_WEBHOOK: 'Refund',
  AUTO_REFUND_STATUS_WEBHOOK: 'Automatic refund',
  PAYMENT_CHARGES_WEBHOOK: 'Fees of a payment',
};

function Content({ data, onSaved, onChange }: { data: PaymentSettings; onSaved: (data: PaymentSettings) => void; onChange: () => void }) {
  const [version, setVersion] = useState(0);
  const { connection, settings, cod, stats, webhook } = data;
  const isOn = connection.source !== 'none' && connection.has_secret_key;
  const isLive = isOn && settings.mode === 'production';

  function saved(next: PaymentSettings) {
    onSaved(next);
    setVersion(version + 1);
    checkSaved(next.connection, '/settings/payments/check', { app_id: next.settings.app_id, secret_key: '', mode: next.settings.mode }, onChange);
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <StatRow>
        <StatCard label="Online payment" value={isLive ? 'Live' : isOn ? 'Test mode' : data.is_simulated ? 'Simulated' : 'Off'} note={isLive ? 'Real money through Cashfree' : isOn ? 'No real money moves' : 'Cashfree is not in use'} />
        <StatCard label="Success rate" value={stats.success_rate === null ? '–' : `${stats.success_rate}%`} note={stats.orders ? `${number(stats.paid)} of ${plural(stats.orders, 'order')}, last ${stats.days} days` : `No online orders in ${stats.days} days`} />
        <StatCard label="Cash on delivery" value={cod.cod_enabled ? 'On' : 'Off'} note={cod.cod_enabled ? `${inr(cod.cod_min_order)} to ${inr(cod.cod_max_order)}${cod.cod_fee ? `, fee ${inr(cod.cod_fee)}` : ''}` : 'Not offered to customers'} />
        <StatCard label="Last notification" value={webhook.last ? timeAgo(webhook.last.at) : 'None yet'} note={webhook.last ? (EVENTS[webhook.last.type ?? ''] ?? webhook.last.type ?? 'From Cashfree') : 'Cashfree reports every payment'} />
      </StatRow>
      {data.is_simulated && (
        <Alert title="Payments are simulated on this computer">
          No keys are saved, so the checkout asks you how each payment should end. On your real website customers cannot pay online until you enter the keys here.
        </Alert>
      )}
      {isOn && !isLive && (
        <Alert tone="warning" title="The store is in test mode">
          Everyone who knows the test cards of Cashfree can order without paying, and gets e-books at once. Such orders are marked as test mode and are in no report. Go live before you invite customers.
        </Alert>
      )}
      <FormLayout
        aside={
          <>
            <Guide title="Where are the keys?" steps={GUIDE}>
              New to Cashfree? Create an account at <Outside href="https://www.cashfree.com/">cashfree.com</Outside> first. Live keys are available after they have approved your business.
            </Guide>
            <WebhookCard
              service="Cashfree"
              webhook={webhook}
              last={
                webhook.last ? (
                  <>
                    {EVENTS[webhook.last.type ?? ''] ?? webhook.last.type ?? 'Notification'}, {timeAgo(webhook.last.at)}.{' '}
                    <span className={webhook.last.ok ? undefined : 'font-medium text-rose'}>{webhook.last.message}</span>
                  </>
                ) : (
                  'Nothing has arrived yet.'
                )
              }
            >
              Here Cashfree reports what happened to a payment. The store sends this address with every order, so you do not have to enter it anywhere. To get notices about disputes too, add it at Cashfree under Developers, Webhooks.
            </WebhookCard>
            {stats.failures.length > 0 && (
              <Card>
                <CardHeader title="Why payments failed" description={`Last ${stats.days} days`} icon={<TrendingDown size={20} />} />
                <Facts rows={stats.failures.map(({ reason, count }) => [reason, number(count)])} className="[&_dt]:shrink" />
              </Card>
            )}
          </>
        }
      >
        <CashfreeForm key={version} payments={data} onSaved={saved} />
        <CodForm cod={cod} onSaved={onChange} />
      </FormLayout>
    </div>
  );
}

const GUIDE = [
  <>
    Log in to the <Outside href="https://merchant.cashfree.com/auth/login">Cashfree dashboard</Outside> and choose test or live mode there.
  </>,
  <>Open Payment Gateway, then Developers, then API Keys. For live keys press “Generate API Keys” and confirm with the code Cashfree sends you.</>,
  <>Copy the App ID and the secret key into this page, press “Check keys” and save.</>,
];
