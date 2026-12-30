import { at, box } from '../geom.mjs';
import { matte, pack, print } from '../props.mjs';

export const fallback = ({ c1, c2, label }, name) => ({
  parts: at(box(17, 19, 8, 0.25, matte(c1), { front: print(pack(1000, 1118, c1, c2, label || name || 'Product'), c1) }), { y: 9.5 }),
  view: { az: 27, el: 15, dist: 5.5, h: 0.76 },
});
