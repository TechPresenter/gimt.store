import type { CategoryNode, SiteBootstrap } from '@/types/api';
import { DEFAULT_SITE_DESIGN } from './design/defaults';

/** The fixed catalogue tree, contact details and the original design, so the shell renders while the API is unreachable. */
type Row = [slug: string, name: string, shortName: string, children: [slug: string, name: string][]];

const TREE: Row[] = [
  ['books-textbooks', 'Books & Textbooks', 'Books', [
    ['school-books', 'School Books'],
    ['college-university-books', 'College & University Books'],
    ['engineering-medical-management', 'Engineering, Medical & Management'],
    ['competitive-exam-books', 'Competitive Exam Books'],
    ['government-exam-books', 'Government Exam Books'],
    ['reference-subject-books', 'Reference & Subject Books'],
    ['story-books-general-knowledge', 'Story Books & General Knowledge'],
  ]],
  ['ebooks-digital-learning', 'E-books & Digital Learning', 'E-books', [
    ['pdf-ebooks', 'PDF E-books'],
    ['competitive-exam-ebooks', 'Competitive Exam E-books'],
    ['academic-study-materials', 'Academic Study Materials'],
    ['digital-notes-guides', 'Digital Notes & Guides'],
    ['practice-papers', 'Practice Papers'],
    ['recorded-courses', 'Recorded Courses'],
    ['premium-study-resources', 'Premium Study Resources'],
  ]],
  ['school-college-stationery', 'School & College Stationery', 'Stationery', [
    ['notebooks-registers', 'Notebooks & Registers'],
    ['pens-pencils-markers', 'Pens, Pencils & Markers'],
    ['erasers-sharpeners', 'Erasers & Sharpeners'],
    ['geometry-boxes', 'Geometry Boxes'],
    ['practical-files', 'Practical Files'],
    ['folders-paper', 'Folders & Paper'],
    ['sticky-notes-highlighters', 'Sticky Notes & Highlighters'],
  ]],
  ['art-craft-supplies', 'Art & Craft Supplies', 'Art & Craft', [
    ['drawing-books', 'Drawing Books'],
    ['sketch-pens-colour-pencils', 'Sketch Pens & Colour Pencils'],
    ['watercolours-paints', 'Watercolours & Paints'],
    ['brushes-canvas', 'Brushes & Canvas'],
    ['craft-paper', 'Craft Paper'],
    ['diy-art-kits', 'DIY Art Kits'],
    ['school-project-materials', 'School Project Materials'],
  ]],
  ['student-essentials', 'Student Essentials', 'Student Essentials', [
    ['school-bags-backpacks', 'School Bags & Backpacks'],
    ['pencil-pouches', 'Pencil Pouches'],
    ['lunch-boxes', 'Lunch Boxes'],
    ['water-bottles', 'Water Bottles'],
    ['study-lamps', 'Study Lamps'],
    ['desk-organizers', 'Desk Organizers'],
    ['school-accessories', 'School Accessories'],
  ]],
  ['educational-electronics', 'Educational Electronics', 'Electronics', [
    ['scientific-calculators', 'Scientific Calculators'],
    ['digital-writing-pads', 'Digital Writing Pads'],
    ['educational-tablets', 'Educational Tablets'],
    ['headphones', 'Headphones'],
    ['usb-drives', 'USB Drives'],
    ['computer-accessories', 'Computer Accessories'],
    ['electronic-learning-devices', 'Electronic Learning Devices'],
  ]],
  ['stem-educational-kits', 'STEM & Educational Kits', 'STEM & Kits', [
    ['robotics-kits', 'Robotics Kits'],
    ['science-experiment-kits', 'Science Experiment Kits'],
    ['coding-kits', 'Coding Kits'],
    ['electronics-learning-kits', 'Electronics Learning Kits'],
    ['mathematics-learning-tools', 'Mathematics Learning Tools'],
    ['puzzle-brain-games', 'Puzzle & Brain Games'],
    ['montessori-learning-kits', 'Montessori Learning Kits'],
  ]],
  ['office-institutional-supplies', 'Office & Institutional Supplies', 'Office Supplies', [
    ['office-stationery', 'Office Stationery'],
    ['printer-paper-cartridges', 'Printer Paper & Cartridges'],
    ['files-folders', 'Files & Folders'],
    ['printing-supplies', 'Printing Supplies'],
    ['school-college-bulk-kits', 'School & College Bulk Kits'],
    ['classroom-supplies', 'Classroom Supplies'],
    ['library-supplies', 'Library Supplies'],
  ]],
];

const node = (id: number, parentId: number | null, slug: string, name: string, shortName: string | null, url: string): CategoryNode => ({
  id, parent_id: parentId, name, short_name: shortName, slug, url,
  tagline: null, icon: null, image: null, tint: null, product_count: 0, children: [],
});

const categories = TREE.map(([slug, name, shortName, children], i): CategoryNode => {
  const id = i + 1;
  const url = `/category/${slug}`;
  return {
    ...node(id, null, slug, name, shortName, url),
    children: children.map(([childSlug, childName], j) => node(id * 100 + j, id, childSlug, childName, null, `${url}/${childSlug}`)),
  };
});

const collection = (slug: string, name: string) => ({ slug, name, icon: null, tagline: null });
const exam = (slug: string, name: string) => ({ slug, name, icon: null });

export const SITE_FALLBACK: SiteBootstrap = {
  settings: {
    store_name: 'GIMT.Store',
    tagline: 'Your Complete Educational Store',
    legal_line: 'A Unit of GIMT Education Group',
    support_phone: '+91 96254 46477',
    support_email: 'support@gimt.store',
    support_hours: 'Mon – Sat, 9 AM – 7 PM',
    whatsapp: null,
    address: { line1: '', city: '', state: '', pincode: '', country: 'India' },
    free_shipping_above: 499,
    cod_enabled: false,
    online_payment_enabled: false,
    payment_methods: [],
    payment_simulator: false,
    whatsapp_updates: false,
    gst_registered: false,
    social: { youtube: '', linkedin: '', instagram: '', facebook: '', x: '' },
    apps: { google_play: '', app_store: '' },
    analytics: { ga4_id: '', gtm_id: '', meta_pixel_id: '', clarity_id: '' },
    verification: { google: '', bing: '', facebook: '' },
    indexnow_key: '',
    return_window_days: 7,
    counting: null,
  },
  categories,
  collections: [
    collection('new-arrivals', 'New Arrivals'),
    collection('best-sellers', 'Best Sellers'),
    collection('trending-products', 'Trending Products'),
    collection('exam-preparation', 'Exam Preparation'),
    collection('back-to-school', 'Back to School'),
    collection('college-essentials', 'College Essentials'),
    collection('combo-packs', 'Combo Packs & Student Kits'),
    collection('discount-store', 'Discount Store'),
    collection('digital-downloads', 'Digital Downloads'),
  ],
  popular_exams: [
    exam('upsc', 'UPSC'),
    exam('ssc', 'SSC'),
    exam('banking', 'Banking'),
    exam('railway', 'Railway'),
    exam('teaching', 'Teaching'),
    exam('defence', 'Defence'),
    exam('state-exams', 'State Exams'),
    exam('engineering', 'Engineering'),
    exam('medical', 'Medical'),
    exam('management', 'Management'),
  ],
  design: DEFAULT_SITE_DESIGN,
  features: {},
  maintenance: null,
};
