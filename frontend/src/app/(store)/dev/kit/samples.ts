import type { ProductCard } from '@/types/api';

const base: ProductCard = {
  id: 0, type: 'physical', is_book: true, is_combo: false, name: '', subtitle: null, slug: 'sample', image: null, mrp: 0, price: 0, discount_percent: 0, deal_ends_at: null,
  in_stock: true, low_stock_left: null, max_per_order: 10, rating_avg: 0, rating_count: 0, is_bestseller: false, is_new: false, brand: null, authors: [],
  category: { name: 'Books & Textbooks', slug: 'books-textbooks', url: '/category/books-textbooks' },
};
const sample = (id: number, fields: Partial<ProductCard>): ProductCard => ({ ...base, id, ...fields });

/** Every state a product card can be in. */
export const SAMPLES: ProductCard[] = [
  sample(1, { name: "Lucent's General Knowledge 2026", image: '/images/categories/books.webp', mrp: 399, price: 299, discount_percent: 25, rating_avg: 4.7, rating_count: 12430, is_bestseller: true }),
  sample(2, { name: 'SSC CGL Complete Guide 2026', image: '/images/strip/school-books.webp', mrp: 699, price: 549, discount_percent: 21, rating_avg: 4.6, rating_count: 8920, authors: ['R. S. Aggarwal', 'Kiran Prakashan'] }),
  sample(3, { name: 'Indian Polity (M. Laxmikanth), revised edition with solved previous year papers', image: '/images/promo/exam-stack.webp', mrp: 999, price: 799, discount_percent: 20, rating_avg: 4.8, rating_count: 9340, low_stock_left: 3 }),
  sample(4, { name: 'Banking Awareness E-book', type: 'digital', image: '/images/categories/ebooks.webp', mrp: 249, price: 149, discount_percent: 40, rating_avg: 4.4, rating_count: 312, max_per_order: 1 }),
  sample(5, { name: 'Robotics Starter Kit', is_book: false, image: '/images/categories/stem.webp', mrp: 1499.5, price: 1499.5, is_new: true }),
  sample(6, { name: 'Out of stock backpack', is_book: false, image: '/images/categories/essentials.webp', mrp: 1299, price: 999, discount_percent: 23, in_stock: false, rating_avg: 4.1, rating_count: 87 }),
  sample(7, { name: 'No picture yet', mrp: 99, price: 79, discount_percent: 20 }),
  sample(8, { name: 'Geometry Box', is_book: false, image: '/images/categories/stationery.webp', mrp: 199, price: 159, discount_percent: 20, rating_avg: 4.5, rating_count: 640 }),
];
