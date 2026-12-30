import type { MessageKey } from './i18n';

/** What a digital product is called on its badge: courses are sold like e-books, but are not books. */
export const digitalLabel = ({ category }: { category: { slug: string } | null }): MessageKey => (category?.slug === 'recorded-courses' ? 'product.course' : 'product.ebook');
