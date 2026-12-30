import { CalendarDays, DoorOpen, Megaphone, Smartphone, Split, Store, type LucideIcon } from 'lucide-react';
import type { ReportConfig } from '@/types/analytics';

/** Ready-made reports to begin with. */
export const STARTERS: { title: string; text: string; Icon: LucideIcon; config: Partial<ReportConfig> }[] = [
  {
    title: 'Best sources',
    text: 'Which websites and apps bring visitors, and how many of them buy.',
    Icon: Split,
    config: { by: 'source', metrics: ['orders', 'revenue', 'conversion_rate', 'sessions', 'bounce_rate'], sort: 'orders', chart: 'bars' },
  },
  {
    title: 'Campaign results',
    text: 'Visits and orders of the links you marked with utm_ words, and where each was clicked.',
    Icon: Megaphone,
    config: { by: 'campaign', then: 'source', metrics: ['sessions', 'visitors', 'orders', 'revenue', 'conversion_rate'], sort: 'sessions', chart: 'bars' },
  },
  {
    title: 'Pages that lose visitors',
    text: 'The pages on which visits begin, and how many people leave there at once.',
    Icon: DoorOpen,
    config: { by: 'landing', then: 'device', metrics: ['sessions', 'bounce_rate', 'seconds', 'views_per_session', 'conversion_rate'], sort: 'sessions', chart: 'none' },
  },
  {
    title: 'Phones against computers',
    text: 'Whether the shop works as well on a phone as on a computer.',
    Icon: Smartphone,
    config: { by: 'device', then: 'browser', metrics: ['sessions', 'bounce_rate', 'seconds', 'conversion_rate', 'revenue'], sort: 'sessions', chart: 'share' },
  },
  {
    title: 'Cities that buy',
    text: 'Where your customers order from, for advertising and delivery.',
    Icon: Store,
    config: { by: 'city', metrics: ['orders', 'revenue', 'sessions', 'conversion_rate'], sort: 'orders', period: '90d', chart: 'bars' },
  },
  {
    title: 'Weekdays',
    text: 'On which days people visit and buy, to plan offers and e-mails.',
    Icon: CalendarDays,
    config: { by: 'weekday', then: 'hour', metrics: ['sessions', 'orders', 'revenue', 'conversion_rate'], sort: 'sessions', period: '90d', chart: 'bars' },
  },
];
