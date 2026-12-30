import type { SectionType } from '@/types/design';

/** The names of backend/config/design.php, for the label at the outline of a section. */
export const SECTION_NAMES: Record<SectionType, string> = {
  hero: 'Big banner slider',
  category_strip: 'Small category tiles',
  promo_cards: 'Promo cards',
  exam_banner: 'Wide banner',
  trio_banners: 'Large banners in a row',
  products: 'Products',
  bestsellers: 'Bestsellers with tabs',
  recently_viewed: 'Recently viewed',
  books_by_exam: 'Exams in one line',
  shop_by_category: 'Category cards',
  shop_by_goal: 'Class, course or exam',
  brands: 'Brands and publishers',
  offers: 'Coupons',
  reviews: 'Customer reviews',
  trust_bar: 'Promises',
  image_banner: 'Picture banner',
  image_text: 'Picture and text',
  rich_text: 'Free text',
  features: 'Icons with text',
  stats: 'Numbers',
  countdown: 'Countdown',
  video: 'Video',
  gallery: 'Picture gallery',
  testimonials: 'Quotes',
  faq: 'Questions and answers',
  newsletter: 'Newsletter',
  marquee: 'Moving text',
  blog_posts: 'Blog articles',
  buttons: 'Buttons',
  spacer: 'Space',
};

export const PART_NAMES: Record<string, string> = { header: 'Header and menu', footer: 'Footer', floating: 'Bars and floating buttons', 'floating:tabs': 'Buttons at the bottom edge', offers: 'Offers page', theme: 'Theme' };

/** Sections whose products, exams or reviews the editor asks the server for. */
export const WITH_DATA: ReadonlySet<SectionType> = new Set<SectionType>(['products', 'bestsellers', 'books_by_exam', 'shop_by_goal', 'shop_by_category', 'brands', 'offers', 'reviews', 'blog_posts']);
