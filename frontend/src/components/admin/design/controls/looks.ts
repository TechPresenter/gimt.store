import type { BannerLook, ImageUrl, Tint } from '@/types/design';

/** The six designed banner looks in small: colours and main picture, for choices and thumbnails. */
export const LOOKS: Record<BannerLook, { name: string; css: string; image: ImageUrl }> = {
  student: { name: 'Student', css: 'linear-gradient(90deg,#37369a,#5150be 45%,#6488dc)', image: '/images/hero/student.webp' },
  exam: { name: 'Exam', css: 'linear-gradient(90deg,#3b2389,#6a3fc9 50%,#7666e6)', image: '/images/exam/student-thumbs-up.webp' },
  ebooks: { name: 'E-books', css: 'linear-gradient(90deg,#3a1d8f,#5a2fc0 45%,#7b54df)', image: '/images/trio/ebooks.webp' },
  school: { name: 'School', css: 'linear-gradient(90deg,#17357f,#1f55ab 48%,#4a83d6)', image: '/images/trio/back-to-school.webp' },
  stem: { name: 'STEM', css: 'linear-gradient(90deg,#1c2c80,#2a52b5 45%,#5b8fe0)', image: '/images/trio/stem.webp' },
  institution: { name: 'Institution', css: 'linear-gradient(90deg,#241a78,#3f3aa8 48%,#8d9be8)', image: '/images/promo/institution.webp' },
};
export const isLook = (value: unknown): value is BannerLook => typeof value === 'string' && value in LOOKS;

/** Soft and strong colour of the small cards. */
export const TINTS: Record<Tint, [soft: string, strong: string]> = {
  pink: ['#fde3ef', '#ea1c77'], lilac: ['#ebe4fe', '#7c3aed'], mint: ['#ddf8f1', '#0f9d6c'], blue: ['#dfe8ff', '#1a6fe8'], peach: ['#fde9dd', '#ef7a14'], violet: ['#e5dcfd', '#6420d4'],
};
export const isTint = (value: unknown): value is Tint => typeof value === 'string' && value in TINTS;
