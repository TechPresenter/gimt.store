import type { QuoteKind } from '@/types/api';

export const QUOTE_KINDS: Record<QuoteKind, string> = {
  bulk_order: 'Bulk order',
  partnership: 'Partnership',
  custom_book_sets: 'Custom book sets',
  lab_stem_kits: 'Lab and STEM kits',
};
