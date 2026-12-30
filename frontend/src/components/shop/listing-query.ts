import type { Facets, ProductQuery, ProductSort } from '@/types/api';

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;
type FilterKey = Exclude<keyof ProductQuery, 'collection' | 'per_page'>;

export const SORTS: { value: ProductSort; label: string }[] = [
  { value: 'relevance', label: 'Most relevant' },
  { value: 'popular', label: 'Most popular' },
  { value: 'newest', label: 'New arrivals' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Customer rating' },
  { value: 'discount', label: 'Biggest discount' },
];

export type MultiKey = 'category' | 'class' | 'subject' | 'exam' | 'course' | 'board' | 'brand' | 'author' | 'language';
/** Checkbox groups of the filter panel, in display order. */
export const GROUPS: { key: MultiKey; facet: Exclude<keyof Facets, 'price' | 'has_ratings'>; title: string }[] = [
  { key: 'category', facet: 'categories', title: 'Category' },
  { key: 'class', facet: 'classes', title: 'Class' },
  { key: 'subject', facet: 'subjects', title: 'Subject' },
  { key: 'exam', facet: 'exams', title: 'Exam' },
  { key: 'course', facet: 'courses', title: 'Course' },
  { key: 'board', facet: 'boards', title: 'Board' },
  { key: 'brand', facet: 'brands', title: 'Publisher & brand' },
  { key: 'author', facet: 'authors', title: 'Author' },
  { key: 'language', facet: 'languages', title: 'Language' },
];
export const RATINGS = ['4', '3', '2'];
export const DISCOUNTS = ['10', '20', '30', '40'];

const MAX_LENGTH = 200;
/** Values of one filter, as many as the API reads. */
const MAX_VALUES = 50;
const SLUGS = /^[a-z0-9-]+(,[a-z0-9-]+)*$/;
const FLAG = /^1$/;
const PRICE = /^\d{1,6}$/;
const VALID: Record<FilterKey, RegExp> = {
  q: /\S/,
  category: SLUGS,
  class: SLUGS,
  subject: SLUGS,
  exam: SLUGS,
  course: SLUGS,
  board: SLUGS,
  brand: SLUGS,
  author: SLUGS,
  language: SLUGS,
  type: /^(physical|digital)$/,
  is_combo: FLAG,
  in_stock: FLAG,
  min_price: PRICE,
  max_price: PRICE,
  min_rating: /^[1-4]$/,
  min_discount: /^[1-9]\d?$/,
  sort: new RegExp(`^(${SORTS.map((s) => s.value).join('|')})$`),
  page: /^[1-9]\d{0,3}$/,
};

/** Reads the filters of a listing URL. Unknown or broken values are dropped; keys in `fixed` belong to the page itself. */
export function parseQuery(params: Awaited<SearchParams>, fixed: ProductQuery, childCategories: string[] = []): ProductQuery {
  const entries = Object.entries(VALID).flatMap(([key, pattern]) => {
    const raw = params[key];
    const typed = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
    const value = pattern === SLUGS ? typed.split(',').slice(0, MAX_VALUES).join(',') : typed.slice(0, MAX_LENGTH);
    const allowed = !(key in fixed) || (key === 'category' && value.split(',').every((slug) => childCategories.includes(slug)));
    return value && allowed && pattern.test(value) ? [[key, value]] : [];
  });
  return Object.fromEntries(entries) as ProductQuery;
}

export const splitSlugs = (value: string | undefined) => value?.split(',').filter(Boolean) ?? [];
export const isFiltered = ({ page, ...rest }: ProductQuery) => Object.values(rest).some(Boolean);
/** Drops every filter but keeps the search words and the chosen order. */
export const withoutFilters = ({ q, sort }: ProductQuery): ProductQuery => ({ q, sort });

export const titleCase = (slug: string) => slug.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/** A chosen main category. The facet lists its subcategories instead. */
export interface MainCategory {
  slug: string;
  name: string;
  /** null when the category is not in the menu. */
  children: string[] | null;
}

export interface FilterChip {
  key: string;
  label: string;
  /** The query without this filter. */
  without: ProductQuery;
}

export function filterChips(query: ProductQuery, facets: Facets, mains: MainCategory[]): FilterChip[] {
  const base = { ...query, page: undefined };
  const chips = GROUPS.flatMap(({ key, facet }) => {
    const slugs = splitSlugs(query[key]);
    return slugs.map((slug) => ({
      key: `${key}-${slug}`,
      label: [...facets[facet], ...(key === 'category' ? mains : [])].find((o) => o.slug === slug)?.name ?? titleCase(slug),
      without: { ...base, [key]: slugs.filter((s) => s !== slug).join(',') || undefined },
    }));
  });
  const add = (key: keyof ProductQuery, label: string) => query[key] && chips.push({ key, label, without: { ...base, [key]: undefined } });
  if (query.min_price || query.max_price) {
    const label = query.min_price && query.max_price ? `₹${query.min_price} to ₹${query.max_price}` : query.max_price ? `Up to ₹${query.max_price}` : `From ₹${query.min_price}`;
    chips.push({ key: 'price', label, without: { ...base, min_price: undefined, max_price: undefined } });
  }
  add('type', query.type === 'digital' ? 'E-books & digital' : 'Printed & physical');
  add('min_rating', `${query.min_rating} stars & above`);
  add('min_discount', `${query.min_discount}% off or more`);
  add('in_stock', 'In stock');
  add('is_combo', 'Combo packs');
  return chips;
}
