import { toned } from '@/lib/design/paint';
import type { ProductQuery } from '@/types/api';
import type { QuickFilter } from './quick-filters';

export interface Rail {
  title: string;
  icon?: string;
  query: ProductQuery;
  /** With #products when it only filters the same page, whose top stays the same. */
  viewAll: string;
}

/** What gives each parent category page its own character. Everything else on the page comes from the API. */
export interface Landing {
  gradient: string;
  points: string[];
  /** In place of `points` while visitors cannot buy. */
  pointsWithoutBuying?: string[];
  quick: { title: string; options: QuickFilter[] };
  /** Chips to the pages of classes, exams or courses. */
  links: ('class' | 'exam' | 'course')[];
  rail: Rail;
  /** Extra block between the rails. */
  extra?: 'ebooks' | 'bulk';
}

const upTo = (...prices: number[]): QuickFilter[] => prices.map((p) => ({ key: 'max_price', value: String(p), label: `Under ₹${p}` }));

export const LANDINGS: Record<string, Landing> = {
  'books-textbooks': {
    gradient: 'linear-gradient(100deg, #fdf0df 0%, #fbdfc0 55%, #f6c99a 100%)',
    points: ['School, college and exam titles', 'Edition, pages and language before you buy', 'Printed books and matching e-books'],
    quick: { title: 'Board', options: [{ key: 'board', value: 'cbse', label: 'CBSE' }, { key: 'board', value: 'icse', label: 'ICSE' }, { key: 'board', value: 'state-board', label: 'State boards' }, { key: 'language', value: 'hindi', label: 'Hindi medium' }] },
    links: ['class', 'exam', 'course'],
    rail: { title: 'New on the shelf', icon: '/images/icons/target.webp', query: { category: 'books-textbooks', sort: 'newest' }, viewAll: '/category/books-textbooks?sort=newest#products' },
  },
  'ebooks-digital-learning': {
    gradient: toned('linear-gradient(100deg, #f3e8ff 0%, #dcc6fd 55%, #b99cf8 100%)'),
    points: ['Download right after payment', 'Read on phone, tablet or laptop', 'Keep them in your GIMT library'],
    pointsWithoutBuying: ['Free sample to read first', 'Read on phone, tablet or laptop', 'E-books, notes and practice papers'],
    quick: { title: 'Budget', options: upTo(99, 199, 499) },
    links: ['exam'],
    rail: { title: 'Practice papers', icon: '/images/icons/target.webp', query: { category: 'practice-papers' }, viewAll: '/category/ebooks-digital-learning/practice-papers' },
    extra: 'ebooks',
  },
  'school-college-stationery': {
    gradient: 'linear-gradient(100deg, #fff6d6 0%, #ffe49a 50%, #d9c2fb 100%)',
    points: ['Notebooks to exam-day pens', 'Single pieces and value packs', 'Easy to reorder every term'],
    quick: { title: 'Budget', options: upTo(99, 199, 499) },
    links: [],
    rail: { title: 'Under ₹99', icon: '/images/icons/bolt.webp', query: { category: 'school-college-stationery', max_price: '99' }, viewAll: '/category/school-college-stationery?max_price=99#products' },
  },
  'art-craft-supplies': {
    gradient: 'linear-gradient(100deg, #ffeae4 0%, #ffcfc4 50%, #f7b6d8 100%)',
    points: ['Colours, paper and brushes', 'Guided kits for beginners', 'Ready for school projects'],
    quick: { title: 'Budget', options: upTo(199, 499, 999) },
    links: [],
    rail: { title: 'DIY kits to start this weekend', icon: '/images/icons/fire.webp', query: { category: 'diy-art-kits,school-project-materials' }, viewAll: '/category/art-craft-supplies/diy-art-kits' },
  },
  'student-essentials': {
    gradient: 'linear-gradient(100deg, #e3f0ff 0%, #bcdcff 55%, #8fc0fb 100%)',
    points: ['Bags, bottles and lunch boxes', 'Lamps and organisers for the desk', 'Made for daily school use'],
    quick: { title: 'Budget', options: upTo(499, 999, 1999) },
    links: [],
    rail: { title: 'Bags for every class', icon: '/images/icons/backpack.webp', query: { category: 'school-bags-backpacks' }, viewAll: '/category/student-essentials/school-bags-backpacks' },
  },
  'educational-electronics': {
    gradient: 'linear-gradient(100deg, #e9eefb 0%, #c3cff2 55%, #93a5e3 100%)',
    points: ['Calculators for school and college', 'Tablets and writing pads for notes', 'Drives and accessories for lab work'],
    quick: { title: 'Budget', options: upTo(999, 1999, 4999) },
    links: [],
    rail: { title: 'Calculators and writing pads', icon: '/images/icons/bolt.webp', query: { category: 'scientific-calculators,digital-writing-pads' }, viewAll: '/category/educational-electronics/scientific-calculators' },
  },
  'stem-educational-kits': {
    gradient: 'linear-gradient(100deg, #fff1dc 0%, #ffd9a0 45%, #a9dcf5 100%)',
    points: ['Robotics, coding and circuits', 'Science experiments step by step', 'Maths tools and brain games'],
    quick: { title: 'Budget', options: upTo(499, 999, 2499) },
    links: [],
    rail: { title: 'Robotics and coding', icon: '/images/icons/trophy.webp', query: { category: 'robotics-kits,coding-kits,electronics-learning-kits' }, viewAll: '/category/stem-educational-kits/robotics-kits' },
  },
  'office-institutional-supplies': {
    gradient: 'linear-gradient(100deg, #efe7fd 0%, #d5c4f9 55%, #a9b8f3 100%)',
    points: ['Paper, files and printing', 'Classroom and library supplies', 'Bulk prices and one invoice'],
    quick: { title: 'Budget', options: upTo(499, 999, 2499) },
    links: [],
    rail: { title: 'Kits for schools and colleges', icon: '/images/icons/bank.webp', query: { category: 'school-college-bulk-kits,classroom-supplies' }, viewAll: '/category/office-institutional-supplies/school-college-bulk-kits' },
    extra: 'bulk',
  },
};
