import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { SectionType } from '@/types/design';

const INK = '#4c3d8f';
const TEXT = '#c9c2e4';
const SOFT = '#ece8fa';
const MAIN = '#7c3aed';
const DEEP = '#4a2f9e';
const SUN = '#ffb703';

type At = [x: number, y: number];

/** Building blocks of the drawings, all in units of the 160 × 100 picture. */
const Line = ({ at: [x, y], w, h = 4, fill = TEXT }: { at: At; w: number; h?: number; fill?: string }) => <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} />;
const Box = ({ at: [x, y], w, h, r = 5, fill = '#fff', line }: { at: At; w: number; h: number; r?: number; fill?: string; line?: boolean }) => <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} stroke={line ? '#d9d2f1' : undefined} />;
const Dot = ({ at: [x, y], r, fill = MAIN }: { at: At; r: number; fill?: string }) => <circle cx={x} cy={y} r={r} fill={fill} />;
const Button = ({ at: [x, y], w = 26, fill = MAIN }: { at: At; w?: number; fill?: string }) => <rect x={x} y={y} width={w} height={8} rx={4} fill={fill} />;
const Path = ({ d, stroke = MAIN, width = 2 }: { d: string; stroke?: string; width?: number }) => <path d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;
/** Mountains and a sun: a picture. */
function Photo({ at: [x, y], w, h, r = 5 }: { at: At; w: number; h: number; r?: number }) {
  return (
    <>
      <Box at={[x, y]} w={w} h={h} r={r} fill="#d9d0f7" />
      <Dot at={[x + w * 0.74, y + h * 0.3]} r={Math.min(w, h) * 0.1} fill="#fff" />
      <path d={`M${x + w * 0.1} ${y + h * 0.84}L${x + w * 0.38} ${y + h * 0.4}L${x + w * 0.56} ${y + h * 0.66}L${x + w * 0.68} ${y + h * 0.52}L${x + w * 0.9} ${y + h * 0.84}Z`} fill="#a78bea" />
    </>
  );
}
/** A pile of books. */
const Books = ({ at: [x, y] }: { at: At }) => (
  <>
    <Box at={[x + 3, y]} w={24} h={7} r={2} fill={SUN} />
    <Box at={[x, y + 8]} w={30} h={7} r={2} fill="#fff" />
    <Box at={[x + 2, y + 16]} w={27} h={7} r={2} fill="#f472b6" />
  </>
);
const Title = ({ w = 40, more = true }: { w?: number; more?: boolean }) => (
  <>
    <Line at={[10, 13]} w={w} h={6} fill={INK} />
    {more && <Line at={[132, 14]} w={18} fill={MAIN} />}
  </>
);
const Product = ({ at: [x, y], w = 31, h = 56 }: { at: At; w?: number; h?: number }) => (
  <>
    <Box at={[x, y]} w={w} h={h} line />
    <Box at={[x + w / 2 - 7, y + 6]} w={14} h={h * 0.36} r={2} fill="#a78bea" />
    <Line at={[x + 4, y + h * 0.58]} w={w - 9} h={3} />
    <Line at={[x + 4, y + h * 0.7]} w={w * 0.4} h={3} fill={INK} />
    <Box at={[x + w - 11, y + h - 11]} w={7} h={7} r={2} fill={MAIN} />
  </>
);
const Star = ({ at: [x, y] }: { at: At }) => <path transform={`translate(${x} ${y}) scale(.36)`} d="M10 0l3 6.6 7 .8-5.2 4.8 1.4 7L10 15.7 3.8 19.2l1.4-7L0 7.4l7-.8z" fill={SUN} />;
const Stars = ({ at: [x, y] }: { at: At }) => [0, 1, 2, 3, 4].map((i) => <Star key={i} at={[x + i * 8, y]} />);
const row = (count: number, draw: (i: number) => ReactNode) => Array.from({ length: count }, (_, i) => <g key={i}>{draw(i)}</g>);
const TINTS = ['#fde3ef', '#ddf8f1', '#dfe8ff', '#fde9dd', '#e5dcfd'];
const STRONG = ['#ea1c77', '#0f9d6c', '#1a6fe8', '#ef7a14', '#6420d4'];
const pick = (list: string[], i: number) => list[i % list.length] ?? MAIN;

const DRAWINGS: Record<SectionType, ReactNode> = {
  hero: (
    <>
      <Box at={[8, 10]} w={144} h={72} r={8} fill={DEEP} />
      <Line at={[18, 24]} w={48} h={7} fill="#fff" />
      <Line at={[18, 35]} w={34} h={7} fill={SUN} />
      <Line at={[18, 48]} w={42} h={3} />
      <Button at={[18, 60]} fill={SUN} />
      <Books at={[88, 38]} />
      <Box at={[126, 24]} w={18} h={13} r={3} />
      <Box at={[128, 46]} w={18} h={13} r={3} fill="#fde3ef" />
      <Line at={[70, 88]} w={10} fill={MAIN} />
      {row(3, (i) => <Dot at={[85 + i * 7, 90]} r={2} fill={TEXT} />)}
    </>
  ),
  category_strip: row(8, (i) => (
    <>
      <Box at={[8 + i * 18.4, 28]} w={15.5} h={44} fill={pick(TINTS, i)} />
      <Dot at={[15.75 + i * 18.4, 42]} r={5} fill={pick(STRONG, i)} />
      <Line at={[11 + i * 18.4, 59]} w={9.5} h={3} fill={INK} />
    </>
  )),
  promo_cards: row(3, (i) => (
    <>
      <Box at={[8 + i * 49, 22]} w={46} h={56} r={6} fill={['#1d68ae', '#a8d99a', '#6a3fc9'][i]} />
      <Line at={[14 + i * 49, 31]} w={24} h={5} fill="#fff" />
      <Line at={[14 + i * 49, 41]} w={18} h={3} fill="#ffffffaa" />
      <Button at={[14 + i * 49, 63]} w={18} fill="#fff" />
      <Box at={[38 + i * 49, 54]} w={11} h={18} r={2} fill={SUN} />
    </>
  )),
  exam_banner: (
    <>
      <Box at={[8, 22]} w={144} h={56} r={7} fill={DEEP} />
      <Line at={[18, 33]} w={50} h={6} fill="#fff" />
      <Line at={[18, 44]} w={30} h={3} fill={SUN} />
      <Button at={[18, 59]} fill={SUN} />
      <Dot at={[122, 44]} r={8} fill="#f9c9a7" />
      <path d="M106 78c0-15 7-22 16-22s16 7 16 22z" fill="#f472b6" />
    </>
  ),
  trio_banners: row(3, (i) => (
    <>
      <Box at={[8 + i * 49, 12]} w={46} h={76} r={6} fill={['#1f55ab', '#5a2fc0', '#2a52b5'][i]} />
      <Line at={[14 + i * 49, 21]} w={28} h={5} fill="#fff" />
      {row(2, (n) => <Line at={[14 + i * 49, 32 + n * 7]} w={20} h={3} fill="#ffffffaa" />)}
      <Photo at={[14 + i * 49, 48]} w={34} h={22} r={3} />
      <Button at={[14 + i * 49, 75]} w={18} fill={SUN} />
    </>
  )),
  products: (
    <>
      <Title />
      {row(4, (i) => <Product at={[10 + i * 36.3, 28]} />)}
    </>
  ),
  bestsellers: (
    <>
      <Title w={34} />
      {row(4, (i) => <Box at={[10 + i * 24, 25]} w={21} h={9} r={4.5} fill={i ? SOFT : MAIN} />)}
      {row(3, (i) => <Product at={[10 + i * 33, 40]} w={29} h={48} />)}
      <Box at={[110, 40]} w={40} h={48} fill={DEEP} />
      <Line at={[116, 47]} w={24} fill={SUN} />
      <Box at={[122, 56]} w={16} h={16} r={2} fill="#fff" />
      <Line at={[116, 78]} w={28} h={5} fill="#fff" />
    </>
  ),
  recently_viewed: (
    <>
      <Dot at={[16, 16]} r={6} fill={SOFT} />
      <Path d="M16 12.5v4l2.5 1.5" width={1.5} />
      <Line at={[26, 13]} w={42} h={6} fill={INK} />
      {row(5, (i) => (
        <>
          <Box at={[10 + i * 28.6, 34]} w={25} h={44} line />
          <Box at={[16 + i * 28.6, 40]} w={13} h={20} r={2} fill="#a78bea" />
          <Line at={[14 + i * 28.6, 67]} w={16} h={3} />
        </>
      ))}
    </>
  ),
  books_by_exam: (
    <>
      <Title />
      {row(7, (i) => (
        <>
          <Dot at={[19 + i * 20.3, 47]} r={9} fill={pick(TINTS, i)} />
          <Dot at={[19 + i * 20.3, 47]} r={3.5} fill={pick(STRONG, i)} />
          <Line at={[12 + i * 20.3, 63]} w={14} h={3} fill={INK} />
        </>
      ))}
    </>
  ),
  shop_by_category: (
    <>
      <Title />
      {row(8, (i) => (
        <>
          <Box at={[10 + (i % 4) * 36, 28 + Math.floor(i / 4) * 32]} w={32} h={28} fill={pick(TINTS, i)} />
          <Line at={[14 + (i % 4) * 36, 34 + Math.floor(i / 4) * 32]} w={14} h={3} fill={INK} />
          <Box at={[28 + (i % 4) * 36, 40 + Math.floor(i / 4) * 32]} w={10} h={12} r={2} fill={pick(STRONG, i)} />
        </>
      ))}
    </>
  ),
  shop_by_goal: (
    <>
      <Title w={48} more={false} />
      {row(3, (i) => (
        <>
          <Box at={[10 + i * 48, 28]} w={44} h={58} fill={pick(TINTS, i + 2)} />
          <Line at={[16 + i * 48, 35]} w={22} h={5} fill={pick(STRONG, i + 2)} />
          {row(6, (n) => <Box at={[16 + i * 48 + (n % 2) * 17, 47 + Math.floor(n / 2) * 12]} w={15} h={9} r={4} />)}
        </>
      ))}
    </>
  ),
  brands: (
    <>
      <Title />
      {row(8, (i) => (
        <>
          <Box at={[10 + (i % 4) * 36, 30 + Math.floor(i / 4) * 30]} w={32} h={25} line />
          <Line at={[17 + (i % 4) * 36, 40 + Math.floor(i / 4) * 30]} w={18} h={5} fill={pick(STRONG, i)} />
        </>
      ))}
    </>
  ),
  offers: (
    <>
      <Title />
      {row(3, (i) => (
        <>
          <Box at={[10 + i * 48, 32]} w={44} h={48} fill={pick(TINTS, i)} />
          <Dot at={[10 + i * 48, 56]} r={4} fill="#fff" />
          <Dot at={[54 + i * 48, 56]} r={4} fill="#fff" />
          <Line at={[19 + i * 48, 40]} w={26} h={7} fill={pick(STRONG, i)} />
          <path d={`M${17 + i * 48} 56h30`} stroke={pick(STRONG, i)} strokeDasharray="3 3" />
          <Box at={[19 + i * 48, 64]} w={26} h={9} r={3} />
        </>
      ))}
    </>
  ),
  reviews: (
    <>
      <Title />
      {row(3, (i) => (
        <>
          <Box at={[10 + i * 48, 30]} w={44} h={52} line />
          <Stars at={[14 + i * 48, 36]} />
          <Line at={[15 + i * 48, 49]} w={33} h={3} />
          <Line at={[15 + i * 48, 56]} w={26} h={3} />
          <Dot at={[20 + i * 48, 71]} r={5} fill={pick(STRONG, i)} />
          <Line at={[28 + i * 48, 70]} w={18} h={3} fill={INK} />
        </>
      ))}
    </>
  ),
  trust_bar: (
    <>
      <Box at={[8, 32]} w={144} h={36} line />
      {row(4, (i) => (
        <>
          <Dot at={[21 + i * 35, 50]} r={6.5} fill={SOFT} />
          <Path d={`M${18 + i * 35} 50l2.5 2.5 4-5`} width={1.8} />
          <Line at={[30 + i * 35, 45]} w={13} h={3.5} fill={INK} />
          <Line at={[30 + i * 35, 52]} w={10} h={3} />
        </>
      ))}
    </>
  ),
  image_banner: (
    <>
      <Photo at={[8, 14]} w={144} h={72} r={7} />
      <Line at={[20, 34]} w={50} h={7} fill="#fff" />
      <Line at={[20, 46]} w={36} h={4} fill="#fff" />
      <Button at={[20, 58]} />
    </>
  ),
  image_text: (
    <>
      <Photo at={[10, 20]} w={64} h={60} />
      <Line at={[84, 24]} w={52} h={6} fill={INK} />
      {row(3, (i) => <Line at={[84, 38 + i * 8]} w={[64, 60, 40][i] ?? 40} />)}
      <Button at={[84, 68]} />
    </>
  ),
  rich_text: (
    <>
      <Line at={[26, 18]} w={60} h={7} fill={INK} />
      {row(3, (i) => <Line at={[26, 34 + i * 8]} w={[108, 102, 70][i] ?? 70} />)}
      <Line at={[26, 62]} w={36} h={5} fill={INK} />
      {row(2, (i) => <Line at={[26, 73 + i * 8]} w={[106, 84][i] ?? 84} />)}
    </>
  ),
  features: (
    <>
      <Line at={[55, 13]} w={50} h={6} fill={INK} />
      {row(3, (i) => (
        <>
          <Box at={[10 + i * 48, 30]} w={44} h={54} line />
          <Box at={[25 + i * 48, 37]} w={14} h={14} r={4} fill={pick(STRONG, i + 1)} />
          <Line at={[19 + i * 48, 58]} w={26} fill={INK} />
          <Line at={[16 + i * 48, 67]} w={32} h={3} />
          <Line at={[21 + i * 48, 73]} w={22} h={3} />
        </>
      ))}
    </>
  ),
  stats: row(4, (i) => (
    <>
      <Line at={[12 + i * 36, 36]} w={28} h={12} fill={pick([MAIN, '#ea1c77', '#0f9d6c', '#ef7a14'], i)} />
      <Line at={[16 + i * 36, 56]} w={20} h={4} />
    </>
  )),
  countdown: (
    <>
      <Line at={[50, 18]} w={60} h={6} fill={INK} />
      {row(4, (i) => (
        <>
          <Box at={[29 + i * 26, 34]} w={22} h={28} fill={DEEP} />
          <Line at={[35 + i * 26, 42]} w={10} h={7} fill="#fff" />
          <Line at={[36 + i * 26, 54]} w={8} h={2.5} fill={SUN} />
        </>
      ))}
      <Button at={[67, 74]} />
    </>
  ),
  video: (
    <>
      <Box at={[24, 14]} w={112} h={72} r={7} fill={DEEP} />
      <Dot at={[80, 48]} r={14} fill="#fff" />
      <path d="M76 41.5v13l11-6.5z" fill={MAIN} />
      <Line at={[34, 77]} w={92} h={3} fill="#ffffff55" />
      <Line at={[34, 77]} w={34} h={3} fill={SUN} />
    </>
  ),
  gallery: row(6, (i) => <Photo at={[10 + (i % 3) * 48, 14 + Math.floor(i / 3) * 38]} w={44} h={34} />),
  testimonials: (
    <>
      {row(2, (i) => (
        <>
          <Box at={[10 + i * 72, 18]} w={68} h={64} r={6} line />
          <path transform={`translate(${17 + i * 72} 25) scale(.55)`} d="M0 18V9C0 3 3 0 9 0v4C6 4 5 6 5 9h5v9zM14 18V9c0-6 3-9 9-9v4c-3 0-4 2-4 5h5v9z" fill={MAIN} />
          {row(3, (n) => <Line at={[17 + i * 72, 42 + n * 7]} w={[54, 50, 32][n] ?? 32} h={3} />)}
          <Dot at={[23 + i * 72, 71]} r={5.5} fill={pick(STRONG, i)} />
          <Line at={[33 + i * 72, 69]} w={24} fill={INK} />
        </>
      ))}
    </>
  ),
  faq: (
    <>
      <Line at={[50, 12]} w={60} h={6} fill={INK} />
      {row(4, (i) => (
        <>
          <Box at={[20, 26 + i * 16.5]} w={120} h={13} r={4} line />
          <Line at={[27, 31 + i * 16.5]} w={[62, 50, 70, 44][i] ?? 50} h={3.5} fill={INK} />
          <Path d={`M129 ${31 + i * 16.5}l2.5 2.5 2.5-2.5`} width={1.5} />
        </>
      ))}
    </>
  ),
  newsletter: (
    <>
      <Box at={[8, 20]} w={144} h={60} r={7} fill={SOFT} />
      <Box at={[20, 38]} w={30} h={22} r={3} fill={MAIN} />
      <Path d="M22 41l13 10 13-10" stroke="#fff" />
      <Line at={[64, 32]} w={54} h={6} fill={INK} />
      <Line at={[64, 43]} w={40} h={3} />
      <Box at={[64, 54]} w={52} h={13} r={4} line />
      <Box at={[119, 54]} w={24} h={13} r={4} fill={MAIN} />
    </>
  ),
  marquee: (
    <>
      <Box at={[0, 38]} w={160} h={24} r={0} fill={DEEP} />
      {row(4, (i) => (
        <>
          <Star at={[4 + i * 44, 46.5]} />
          <Line at={[15 + i * 44, 48]} w={26} fill="#fff" />
        </>
      ))}
      <Path d="M92 76H68m6-5-6 5 6 5" />
    </>
  ),
  blog_posts: (
    <>
      <Title />
      {row(3, (i) => (
        <>
          <Box at={[10 + i * 48, 28]} w={44} h={58} line />
          <Photo at={[10 + i * 48, 28]} w={44} h={28} />
          <Line at={[15 + i * 48, 62]} w={33} fill={INK} />
          <Line at={[15 + i * 48, 70]} w={28} h={3} />
          <Line at={[15 + i * 48, 77]} w={14} h={3} fill={MAIN} />
        </>
      ))}
    </>
  ),
  buttons: (
    <>
      <Box at={[14, 41]} w={40} h={18} r={9} fill={MAIN} />
      <Line at={[24, 48]} w={20} fill="#fff" />
      <Box at={[60, 41]} w={40} h={18} r={9} fill={SUN} />
      <Line at={[70, 48]} w={20} fill={INK} />
      <rect x={106} y={41} width={40} height={18} rx={9} fill="#fff" stroke={MAIN} strokeWidth={1.5} />
      <Line at={[116, 48]} w={20} fill={MAIN} />
    </>
  ),
  spacer: (
    <>
      <Box at={[16, 10]} w={128} h={18} fill={SOFT} />
      <Box at={[16, 72]} w={128} h={18} fill={SOFT} />
      <Path d="M80 36v28m-5-23 5-5 5 5m-10 18 5 5 5-5" />
      <path d="M30 50h36m28 0h36" stroke={TEXT} strokeDasharray="4 4" />
    </>
  ),
};

/** Small drawing of a section type. */
export function SectionThumb({ type, className }: { type: SectionType; className?: string }) {
  return (
    <svg viewBox="0 0 160 100" aria-hidden className={cn('block w-full bg-[#faf9ff]', className)}>
      {DRAWINGS[type]}
    </svg>
  );
}
