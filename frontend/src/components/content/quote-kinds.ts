import type { QuoteKind } from '@/types/api';

interface QuoteKindCopy {
  kind: QuoteKind;
  title: string;
  /** h1 of /bulk-order?kind=… */
  headline: string;
  text: string;
}

export const QUOTE_KINDS: QuoteKindCopy[] = [
  {
    kind: 'bulk_order',
    title: 'Bulk or institutional order',
    headline: 'Bulk orders for schools and colleges',
    text: 'Books, stationery, bags and classroom supplies in quantity, at special prices, with one invoice for your institution.',
  },
  {
    kind: 'partnership',
    title: 'School or college partnership',
    headline: 'Partner with us for the whole academic year',
    text: 'One contact and agreed prices for the books and supplies that your students and staff need through the year.',
  },
  {
    kind: 'custom_book_sets',
    title: 'Customized book sets',
    headline: 'Book sets made for your classes',
    text: 'Send us your book list. We pack a ready set for every student, class by class, with stationery if you like.',
  },
  {
    kind: 'lab_stem_kits',
    title: 'Lab and STEM kits',
    headline: 'Lab and STEM kits for schools',
    text: 'Robotics, coding, electronics and science kits in classroom quantities, chosen for the age of your students.',
  },
];
