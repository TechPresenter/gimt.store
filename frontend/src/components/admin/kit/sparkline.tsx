import { useId } from 'react';

const POINTS = 8;
const W = 100;
const H = 50;

/** Sums neighbours until about eight points are left, so that the line shows the direction instead of every day. */
function condense(values: number[]): number[] {
  const size = Math.ceil(values.length / POINTS);
  if (size === 1) return values;
  const rest = values.length % size;
  return Array.from({ length: Math.floor(values.length / size) }, (_, i) => values.slice(rest + i * size, rest + (i + 1) * size).reduce((sum, v) => sum + v, 0));
}

/** Tiny trend line for tiles and table rows. Decoration only: the number beside it says the same. */
export function Sparkline({ values, color, className }: { values: number[]; color: string; className?: string }) {
  const id = useId();
  const points = condense(values);
  const min = Math.min(...points);
  const span = Math.max(...points) - min;
  const xy = points.map((v, i): [number, number] => [(i / Math.max(1, points.length - 1)) * W, span ? H - 5 - ((v - min) / span) * (H - 15) : H / 2]);
  const line = xy.reduce((path, [x, y], i) => {
    const before = xy[i - 1];
    if (!before) return `M${x} ${y}`;
    const middle = (before[0] + x) / 2;
    return `${path}C${middle} ${before[1]} ${middle} ${y} ${x} ${y}`;
  }, '');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className={className}>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor={color} stopOpacity="0.22" />
        <stop offset="1" stopColor={color} stopOpacity="0" />
      </linearGradient>
      <path d={`${line}L${W} ${H}L0 ${H}Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
