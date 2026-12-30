import { Check, ShieldCheck, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { CopyButton } from '@/components/ui/copy-button';
import { plural } from '@/lib/format';
import type { AnalyticsSettings } from '@/types/analytics';

const KEPT = [
  'Pages that were opened, for how long, and how far down they were read',
  'The website, app or campaign a visitor came from',
  'Kind of device, browser, system, width of the screen and language',
  'Search words, and steps such as putting something into the cart',
  'Which order came out of a visit',
  'Clicks on buttons and links, added up for each page',
];
const NOT_KEPT = ['Names, phone numbers, e-mail and postal addresses', 'The internet address of a visitor', 'What somebody types into a form', 'What people do on other websites'];

/** For the owner's privacy page; follows what is switched on. */
const textFor = ({ recognise_returning, keep_months, location }: AnalyticsSettings) =>
  [
    'We count the visits to our shop on our own server. For each visit we store the pages that were opened and for how long, the website or campaign the visit came from, the kind of device, browser, screen width and language, search words, and steps such as putting a product into the cart or placing an order.',
    `We also store the ${location?.has_cities ? 'country, state and city' : 'country'} of the visit. ${location ? 'It is found with the internet address, which is not stored in the statistics.' : 'It comes from the time zone of your browser. Your internet address is not stored in the statistics.'}`,
    recognise_returning
      ? 'Your browser keeps a random number so that pages of one visit belong together. It changes every day. Only if you allow statistics do we keep it for up to 13 months, to see how many people come back.'
      : 'Your browser keeps a random number so that pages of one visit belong together. It changes every day, so we do not recognise you when you come back later.',
    `Single visits are deleted after ${plural(keep_months, 'month')}. After that only the totals of each day are left.`,
  ].join('\n\n');

export function PrivacyCard({ settings }: { settings: AnalyticsSettings }) {
  return (
    <ChartCard
      title="What is stored and what is not"
      icon={<ShieldCheck />}
      footer="The text is only about the shop’s own statistics. If you connect Google Analytics or Clarity, name them on your privacy page as well."
    >
      <List title="Stored for a visit" icon={<Check size={15} className="text-mint" />} items={[...KEPT, settings.location?.has_cities ? 'Country, state and city' : 'Country']} />
      <List title="Never stored" icon={<X size={15} className="text-ink-500" />} items={NOT_KEPT} className="mt-4" />
      <CopyButton text={textFor(settings)} label="Copy a text for your privacy page" className="mt-3 -ml-2 self-start" />
    </ChartCard>
  );
}

const List = ({ title, icon, items, className }: { title: string; icon: ReactNode; items: string[]; className?: string }) => (
  <div className={className}>
    <h3 className="font-body text-[13px] font-semibold text-ink-950">{title}</h3>
    <ul className="mt-2 grid gap-1.5">
      {items.map((item) => (
        <li key={item} className="flex gap-2 text-[13.5px] leading-snug text-ink-900">
          <span aria-hidden className="mt-0.5 shrink-0">
            {icon}
          </span>
          {item}
        </li>
      ))}
    </ul>
  </div>
);
