'use client';

import { ArrowRight, CreditCard, Eye, Filter, PackageCheck, ShoppingCart, Users } from 'lucide-react';
import Link from 'next/link';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Funnel } from '@/components/admin/kit/funnel';
import { EmptyState } from '@/components/ui/empty-state';
import { navItemOf } from '@/lib/admin/nav';
import { useAdmin } from '@/lib/admin/session';
import { percent } from '@/lib/format';
import type { FunnelStep } from '@/types/analytics';

type Step = FunnelStep['key'];
const ICONS: Record<Step, typeof Users> = { visit: Users, product: Eye, cart: ShoppingCart, checkout: CreditCard, purchase: PackageCheck };

/** Why people get lost on the way to a step, and the pages of the panel where something can be done about it. */
const HELP: Record<Exclude<Step, 'visit'>, { title: string; text: string; links: [label: string, href: string][] }> = {
  product: {
    title: 'Most people leave before they open a product.',
    text: 'Show good offers and the right categories at the top of the pages on which visits begin, and look at what people search for in vain.',
    links: [['Where visits begin', '/admin/analytics/pages?view=landing'], ['Search terms', '/admin/reports/search'], ['Homepage', '/admin/appearance/website']],
  },
  cart: {
    title: 'Products are looked at, but not put into the cart.',
    text: 'Price, pictures, reviews and the time of delivery decide here. Begin with the products that many people look at.',
    links: [['Products bought seldom', '#missed'], ['Coupons', '/admin/coupons'], ['Reviews', '/admin/reviews']],
  },
  checkout: {
    title: 'Carts are filled, but people do not go on.',
    text: 'A mail that reminds them of the cart brings many back. A lower limit for free delivery helps too.',
    links: [['Reminder by e-mail', '/admin/email/flows'], ['Reminder on WhatsApp', '/admin/whatsapp'], ['Free delivery', '/admin/shipping/methods']],
  },
  purchase: {
    title: 'People begin the checkout, but do not finish it.',
    text: 'Usually a way to pay is missing, delivery costs more than expected, or their pincode is not served.',
    links: [['Ways to pay', '/admin/settings/payments'], ['Delivery prices', '/admin/shipping/methods'], ['Pincodes', '/admin/shipping/pincodes']],
  },
};

export function FunnelCard({ steps }: { steps: FunnelStep[] }) {
  const { can } = useAdmin();
  const worst = steps.slice(1).reduce<FunnelStep | null>((low, step) => (step.from_previous !== null && step.from_previous < (low?.from_previous ?? 100) ? step : low), null);
  const help = worst && worst.key !== 'visit' ? HELP[worst.key] : null;
  const links = help?.links.filter(([, href]) => {
    const item = navItemOf(href);
    return href.startsWith('#') || (!!item && can(item.resource));
  });
  return (
    <ChartCard title="From a visit to an order" help="A visit counts for a step when it came at least that far, also when it skipped a step, for example with a link straight to the cart." icon={<Filter />}>
      {steps[0]?.sessions ? (
        <>
          <Funnel label="Steps from a visit to an order" unit="visits" steps={steps.map(({ sessions, ...step }) => ({ ...step, value: sessions, icon: icon(step.key) }))} />
          {worst && help && (
            <div className="mt-4 rounded-xl bg-soft p-4 text-[13.5px] leading-snug">
              <p className="font-semibold text-ink-950">
                {help.title} Only {percent(worst.from_previous ?? 0, 1)} went on.
              </p>
              <p className="mt-1 text-ink-600">{help.text}</p>
              {!!links?.length && (
                <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5">
                  {links.map(([label, href]) => (
                    <li key={href}>
                      <Link href={href} className="inline-flex min-h-7 items-center gap-1 font-semibold text-brand-700 hover:underline">
                        {label} <ArrowRight size={14} aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      ) : (
        <EmptyState compact icon={<Filter />} title="No visits in this period" className="my-auto" />
      )}
    </ChartCard>
  );
}

const icon = (key: Step) => {
  const Icon = ICONS[key];
  return <Icon />;
};
