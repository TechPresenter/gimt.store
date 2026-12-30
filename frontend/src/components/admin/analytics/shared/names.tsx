import {
  Bot, CircleUserRound, CreditCard, Download, ExternalLink, Eye, FileText, House, LayoutList, LogIn, Mail, MapPin, Megaphone, MessageCircle, MessagesSquare, Monitor, MousePointer2, Newspaper, Package, PackageCheck, Phone,
  Search, SearchX, Share2, ShoppingCart, Smartphone, Tablet, Tags, Trash2, UserPlus, type LucideIcon,
} from 'lucide-react';
import { Flag, isCountry } from '@/components/ui/flag';
import type { Channel, DeviceKind, Dimension, GoalName, PageKind, ReportMetric, TrafficFilter, TrafficNumbers } from '@/types/analytics';
import { duration, inr, number, percent } from '@/lib/format';

interface Name {
  label: string;
  Icon: LucideIcon;
}

export const CHANNELS: Record<Channel, Name & { text: string }> = {
  search: { label: 'Search engines', Icon: Search, text: 'Google, Bing and others, without advertisements' },
  direct: { label: 'Direct', Icon: MousePointer2, text: 'Typed the address, opened a bookmark, or the app did not say where the link was' },
  messaging: { label: 'Messages', Icon: MessageCircle, text: 'WhatsApp, Telegram and other messengers' },
  social: { label: 'Social media', Icon: Share2, text: 'Instagram, Facebook, YouTube and others' },
  ads: { label: 'Advertising', Icon: Megaphone, text: 'Paid clicks from Google, Meta or Microsoft' },
  campaign: { label: 'Other campaigns', Icon: Tags, text: 'Links you marked yourself with the name of a campaign' },
  email: { label: 'E-mail', Icon: Mail, text: 'Links in e-mails' },
  referral: { label: 'Other websites', Icon: ExternalLink, text: 'Links on other websites' },
  ai: { label: 'AI assistants', Icon: Bot, text: 'ChatGPT, Gemini, Perplexity and others' },
};

export const DEVICES: Record<DeviceKind, Name> = {
  phone: { label: 'Phone', Icon: Smartphone },
  computer: { label: 'Computer', Icon: Monitor },
  tablet: { label: 'Tablet', Icon: Tablet },
};

export const KINDS: Record<PageKind, Name> = {
  home: { label: 'Homepage', Icon: House },
  product: { label: 'Product pages', Icon: Package },
  category: { label: 'Categories', Icon: LayoutList },
  listing: { label: 'Product lists', Icon: Tags },
  search: { label: 'Search', Icon: Search },
  cart: { label: 'Cart', Icon: ShoppingCart },
  checkout: { label: 'Checkout', Icon: CreditCard },
  account: { label: 'Customer account', Icon: CircleUserRound },
  content: { label: 'Articles and information', Icon: Newspaper },
  other: { label: 'Other pages', Icon: FileText },
};

export const GOALS: Record<GoalName | 'view', Name> = {
  view: { label: 'Opened a page', Icon: Eye },
  view_item: { label: 'Looked at a product', Icon: Package },
  add_to_cart: { label: 'Put something in the cart', Icon: ShoppingCart },
  remove_from_cart: { label: 'Took something out of the cart', Icon: Trash2 },
  begin_checkout: { label: 'Went to the checkout', Icon: CreditCard },
  add_payment_info: { label: 'Chose how to pay', Icon: CreditCard },
  purchase: { label: 'Placed an order', Icon: PackageCheck },
  search: { label: 'Searched', Icon: Search },
  sign_up: { label: 'Opened an account', Icon: UserPlus },
  login: { label: 'Logged in', Icon: LogIn },
  generate_lead: { label: 'Sent an enquiry', Icon: MessagesSquare },
  newsletter: { label: 'Joined the newsletter', Icon: Mail },
  whatsapp_click: { label: 'Clicked on WhatsApp', Icon: MessageCircle },
  phone_click: { label: 'Clicked on the phone number', Icon: Phone },
  email_click: { label: 'Clicked on the e-mail address', Icon: Mail },
  download: { label: 'Downloaded a file', Icon: Download },
  outbound: { label: 'Went to another website', Icon: ExternalLink },
};

export const DIMENSIONS: Record<Dimension, string> = {
  channel: 'Channel', source: 'Source', referrer: 'Website with the link', campaign: 'Campaign', medium: 'Campaign medium', term: 'Campaign word', content: 'Campaign content',
  page: 'Page', landing: 'First page', exit: 'Last page', kind: 'Kind of page', product: 'Product',
  country: 'Country', region: 'State', city: 'City', language: 'Language',
  device: 'Device', browser: 'Browser', os: 'System', screen: 'Screen width',
  visitor: 'New or returning', day: 'Day', weekday: 'Weekday', hour: 'Hour',
};

/** What a filter is called, and the dimension its values come from. */
export const FILTER_NAMES: Record<TrafficFilter, { label: string; by: Dimension }> = {
  channel: { label: 'Channel', by: 'channel' }, source: { label: 'Source', by: 'source' }, campaign: { label: 'Campaign', by: 'campaign' },
  device: { label: 'Device', by: 'device' }, browser: { label: 'Browser', by: 'browser' }, os: { label: 'System', by: 'os' },
  country: { label: 'Country', by: 'country' }, region: { label: 'State', by: 'region' }, city: { label: 'City', by: 'city' },
  landing: { label: 'First page', by: 'landing' }, path: { label: 'Page', by: 'page' }, visitor: { label: 'New or returning', by: 'visitor' },
};
/** Value of a filter for visits of which the value is not known; an empty one would be no filter. */
export const UNKNOWN = '-';
const countries = new Intl.DisplayNames('en', { type: 'region' });
/** A filter in words when only its value is known, e.g. after a reload: "Phone", "India", "Bihar". */
export function filterText(name: TrafficFilter, value: string): string {
  if (value === UNKNOWN) return name === 'source' ? CHANNELS.direct.label : 'Not known';
  if (name === 'channel') return CHANNELS[value as Channel]?.label ?? value;
  if (name === 'device') return DEVICES[value as DeviceKind]?.label ?? value;
  if (name === 'visitor') return value === 'returning' ? 'Returning' : 'New or not recognised';
  if (name === 'country') return isCountry(value) ? (countries.of(value) ?? value) : value;
  return name === 'region' || name === 'city' ? value.replace(/, [A-Z]{2}$/, '') : value;
}
/** Filter that a click on a row of this dimension sets. */
export const filterOf = (by: Dimension) => (Object.keys(FILTER_NAMES) as TrafficFilter[]).find((name) => FILTER_NAMES[name].by === by);

const rate = (value: number) => percent(value, 1);
export const METRICS: Record<ReportMetric, { label: string; text: string; format: (value: number) => string; inverse?: boolean }> = {
  visitors: { label: 'Visitors', text: 'Different people, as far as a browser tells. The same person on a phone and a computer counts twice.', format: number },
  sessions: { label: 'Visits', text: 'A visit ends after 30 minutes without a sign of life. One person can come several times.', format: number },
  views: { label: 'Page views', text: 'Every page that was opened, also the same one again.', format: number },
  views_per_session: { label: 'Pages per visit', text: 'How many pages people open in one visit, on average.', format: (value) => value.toFixed(1) },
  bounce_rate: { label: 'Bounce rate', text: 'Visits with a single page on which nothing was done: no search, no cart, no enquiry. Lower is better.', format: rate, inverse: true },
  seconds: { label: 'Average visit', text: 'Time in which the shop was really in view and in use. A tab in the background does not count.', format: duration },
  returning_rate: { label: 'Returning visitors', text: 'Share of the visits of people who were here before. Only complete when “Recognise returning visitors” is on.', format: rate },
  orders: { label: 'Orders', text: 'Orders placed in a visit that was counted.', format: number },
  revenue: { label: 'Revenue', text: 'Amount of these orders, with GST and delivery.', format: (value) => inr(Math.round(value)) },
  conversion_rate: { label: 'Conversion rate', text: 'Visits with an order, out of a hundred.', format: (value) => percent(value, 2) },
};
const OF_VIEWS: Dimension[] = ['page', 'kind', 'product'];
/** One visit can open several of these. */
export const isOfViews = (by: Dimension) => OF_VIEWS.includes(by);
/** Name of a number in rows of this dimension: a page has the time that was spent on it, not the length of the visit. */
export const metricLabel = (metric: ReportMetric, by: Dimension) => (metric === 'seconds' && isOfViews(by) ? 'Time on the page' : METRICS[metric].label);
export const show = (metric: ReportMetric, value: TrafficNumbers[ReportMetric]) => (value === null ? '–' : METRICS[metric].format(value));

/** Icon in front of a row: flag, device, sign of the channel or kind of page. */
export function RowIcon({ by, value }: { by: Dimension; value: string }) {
  if (by === 'country' || by === 'region' || by === 'city') {
    // "IN", "Bihar, IN", "Patna, Bihar, IN"
    const country = value.slice(-2);
    return isCountry(country) ? <Flag country={country} className="h-3.75! w-5!" /> : <MapPin aria-hidden />;
  }
  const Icon = by === 'channel' ? CHANNELS[value as Channel]?.Icon : by === 'device' ? DEVICES[value as DeviceKind]?.Icon : by === 'kind' ? KINDS[value as PageKind]?.Icon : undefined;
  if (Icon) return <Icon aria-hidden />;
  return value === '' && (by === 'channel' || by === 'device' || by === 'kind') ? <SearchX aria-hidden /> : null;
}
