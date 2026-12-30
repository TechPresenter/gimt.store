import type { AdminProduct, AdminProductInput } from '@/types/admin';
import { checkIsbn } from '../isbn';

export type ProductKind = 'book' | 'ebook' | 'item' | 'combo';
type Book = NonNullable<AdminProductInput['book']>;

/** The API's input with fields that may be empty while someone types. The first picture is the cover. */
export type ProductValues = Omit<AdminProductInput, 'image' | 'category_id' | 'mrp' | 'price' | 'weight_grams' | 'book'> & {
  category_id: number | null;
  mrp: number | null;
  price: number | null;
  weight_grams: number | null;
  book: Book;
};

const NO_BOOK: Book = { isbn13: null, isbn10: null, edition: null, language: null, pages: null, binding: null, publication_year: null };

const BLANK: ProductValues = {
  type: 'physical', is_book: false, is_combo: false,
  sku: '', name: '', slug: '', subtitle: null, short_description: null, description: null, highlights: [],
  category_id: null, brand_id: null, vendor_id: null,
  mrp: null, price: null, cost_price: null, gst_rate: 18, hsn_code: null,
  stock_qty: 0, low_stock_threshold: 10, max_per_order: 20, weight_grams: null,
  images: [], specs: [], status: 'draft',
  is_featured: false, is_bestseller: false, is_trending: false, is_new: true, is_returnable: true,
  book: NO_BOOK, author_ids: [], term_ids: [], bundle_items: [], seo_title: null, seo_description: null,
};

export const PRESETS: Record<ProductKind, Partial<ProductValues>> = {
  book: { type: 'physical', is_book: true, is_combo: false, gst_rate: 0, hsn_code: '4901', is_returnable: true, book: { ...NO_BOOK, language: 'English', binding: 'Paperback' } },
  ebook: { type: 'digital', is_book: true, is_combo: false, gst_rate: 18, hsn_code: '998431', is_returnable: false, max_per_order: 1, weight_grams: 0, status: 'draft', book: { ...NO_BOOK, language: 'English', binding: 'PDF' } },
  item: { type: 'physical', is_book: false, is_combo: false, gst_rate: 18, hsn_code: null, is_returnable: true },
  combo: { type: 'physical', is_book: false, is_combo: true, gst_rate: 18, hsn_code: null, is_returnable: true },
};

export const kindOf = ({ type, is_book, is_combo }: Pick<ProductValues, 'type' | 'is_book' | 'is_combo'>): ProductKind => (is_combo ? 'combo' : type === 'digital' ? 'ebook' : is_book ? 'book' : 'item');

export const blankProduct = (kind: ProductKind): ProductValues => ({ ...BLANK, ...PRESETS[kind] });

export function valuesOf(product: AdminProduct): ProductValues {
  const { image, images, book } = product;
  const cover = image === null ? undefined : (images.find((picture) => picture.path === image) ?? { path: image, alt: null });
  const known = Object.keys(BLANK) as (keyof ProductValues)[];
  return {
    ...(Object.fromEntries(known.map((key) => [key, product[key]])) as ProductValues),
    images: cover ? [cover, ...images.filter((picture) => picture.path !== image)] : images,
    book: book ?? NO_BOOK,
  };
}

/** What POST and PUT take. Rows left empty are dropped. */
export const bodyOf = (values: ProductValues) => ({
  ...values,
  image: values.images[0]?.path ?? null,
  highlights: values.highlights.map((line) => line.trim()).filter(Boolean),
  specs: values.specs.filter((spec) => spec.label.trim() || spec.value.trim()),
  bundle_items: values.is_combo ? values.bundle_items.map(({ product_id, qty }) => ({ product_id, qty })) : [],
  book: values.is_book ? values.book : null,
  author_ids: values.is_book ? values.author_ids : [],
});

export function problemsOf(values: ProductValues): Record<string, string> {
  const problems: Record<string, string> = {};
  if (values.name.trim().length < 2) problems.name = 'Enter a name.';
  if (values.category_id === null) problems.category_id = 'Choose a category.';
  if (!values.sku.trim()) problems.sku = 'Enter a SKU, or let us suggest one.';
  if (!values.mrp) problems.mrp = 'Enter the MRP.';
  if (!values.price) problems.price = 'Enter the selling price.';
  else if (values.mrp && values.price > values.mrp) problems.price = 'The selling price cannot be higher than the MRP.';
  if (values.type === 'physical' && !values.weight_grams) problems.weight_grams = 'Enter the weight with packing. Delivery charges depend on it.';
  if (values.is_combo && values.status === 'active' && !values.bundle_items.length) problems.bundle_items = 'Add the products of this pack before it goes on sale.';
  if (values.is_book) {
    for (const field of ['isbn13', 'isbn10'] as const) {
      const { ok, message } = checkIsbn(values.book[field]);
      if (!ok) problems[`book.${field}`] = message ?? 'Check this ISBN.';
    }
  }
  return problems;
}

const PREFIX: Record<ProductKind, string> = { book: 'BK', ebook: 'EB', item: 'IT', combo: 'CB' };

/** "BK-INDPOL-7F3K": readable, and unlikely to exist already. */
export function suggestSku(name: string, kind: ProductKind): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]+/g, '').split(' ').filter(Boolean);
  const short = words.slice(0, 2).map((word) => word.slice(0, 3)).join('');
  return [PREFIX[kind], short, Date.now().toString(36).slice(-4).toUpperCase()].filter(Boolean).join('-');
}
