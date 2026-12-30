/** QR codes (ISO/IEC 18004) for short texts: bytes, versions 1 to 10, error correction M. */

/** Per version: all codewords, codewords for error correction in each block, number of blocks. */
const VERSIONS = [[26, 10, 1], [44, 16, 1], [70, 26, 1], [100, 18, 2], [134, 24, 2], [172, 16, 4], [196, 18, 4], [242, 22, 4], [292, 22, 5], [346, 26, 5]] as const;

const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

type Grid = boolean[][];
const bit = (value: number, i: number) => ((value >>> i) & 1) === 1;

/** Product in GF(2⁸) with the polynomial 0x11d. */
function multiply(a: number, b: number): number {
  let product = 0;
  for (let i = 7; i >= 0; i--) product = (product << 1) ^ ((product >>> 7) * 0x11d) ^ (bit(b, i) ? a : 0);
  return product;
}

/** Reed-Solomon: what is left of the data after dividing by the generator polynomial. */
function correction(data: number[], degree: number): number[] {
  let generator = [1];
  for (let i = 0, root = 1; i < degree; i++, root = multiply(root, 2)) {
    generator = [...generator, 0].map((value, j) => value ^ multiply(generator[j - 1] ?? 0, root));
  }
  const rest = new Array<number>(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift()!;
    rest.push(0);
    generator.slice(1).forEach((value, i) => (rest[i]! ^= multiply(value, factor)));
  }
  return rest;
}

/** Text as codewords: mode, length, bytes, padding. Null when it does not fit. */
function dataOf(bytes: Uint8Array, version: number, room: number): number[] | null {
  const bits: boolean[] = [];
  const put = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push(bit(value, i));
  };
  put(4, 4);
  put(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((byte) => put(byte, 8));
  if (bits.length > room * 8) return null;
  put(0, Math.min(4, room * 8 - bits.length));
  put(0, -bits.length & 7);
  for (let pad = 0xec; bits.length < room * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
  return Array.from({ length: room }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((sum, on) => sum * 2 + Number(on), 0));
}

/** The data in blocks with their error correction, mixed as they are drawn. The last blocks may be one codeword longer. */
function interleave(data: number[], [total, degree, count]: (typeof VERSIONS)[number]): number[] {
  const short = Math.floor(total / count) - degree;
  const longFrom = count - (total % count);
  let start = 0;
  const blocks = Array.from({ length: count }, (_, i) => {
    const part = data.slice(start, (start += short + Number(i >= longFrom)));
    return { part, check: correction(part, degree) };
  });
  const mixed = (length: number, of: (block: (typeof blocks)[number]) => number[]) => Array.from({ length }, (_, i) => blocks.flatMap((block) => of(block)[i] ?? [])).flat();
  return [...mixed(short + 1, (block) => block.part), ...mixed(degree, (block) => block.check)];
}

/** Adds the remainder of a division to the number itself: format and version carry their own correction. */
function withRemainder(value: number, polynomial: number, degree: number): number {
  let rest = value << degree;
  for (let i = 31 - Math.clz32(rest); i >= degree; i--) if (bit(rest, i)) rest ^= polynomial << (i - degree);
  return (value << degree) | rest;
}

function centres(version: number, size: number): number[] {
  if (version === 1) return [];
  const last = size - 7;
  return version < 7 ? [6, last] : [6, (6 + last) / 2, last];
}

/** Everything but the data: finders, timing, alignment, version. `taken` marks where no data may go. */
function frame(version: number): { grid: Grid; taken: Grid } {
  const size = version * 4 + 17;
  const [grid, taken] = [0, 1].map(() => Array.from({ length: size }, () => new Array<boolean>(size).fill(false))) as [Grid, Grid];
  const set = (x: number, y: number, dark: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    grid[y]![x] = dark;
    taken[y]![x] = true;
  };
  const rings = (x: number, y: number, radius: number, isDark: (ring: number) => boolean) => {
    for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) set(x + dx, y + dy, isDark(Math.max(Math.abs(dx), Math.abs(dy))));
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]] as const) rings(x, y, 4, (ring) => ring !== 2 && ring !== 4);
  const places = centres(version, size);
  for (const y of places) for (const x of places) if (!(x === 6 && (y === 6 || y === size - 7)) && !(y === 6 && x === size - 7)) rings(x, y, 2, (ring) => ring !== 1);
  if (version >= 7) {
    const code = withRemainder(version, 0x1f25, 12);
    for (let i = 0; i < 18; i++) {
      const [far, near] = [size - 11 + (i % 3), Math.floor(i / 3)];
      set(far, near, bit(code, i));
      set(near, far, bit(code, i));
    }
  }
  setFormat(0, size, set);
  return { grid, taken };
}

/** Level M and the mask, written twice beside the finders, and the module that is always dark. */
function setFormat(mask: number, size: number, set: (x: number, y: number, dark: boolean) => void): void {
  const code = withRemainder(mask, 0x537, 10) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const near = i < 6 ? i : i < 8 ? i + 1 : 14 - i;
    if (i < 8) set(8, near, bit(code, i));
    else set(i === 8 ? 7 : near, 8, bit(code, i));
    if (i < 8) set(size - 1 - i, 8, bit(code, i));
    else set(8, size - 15 + i, bit(code, i));
  }
  set(8, size - 8, true);
}

/** The bits run up and down in columns of two, from the right, past what is taken. */
function setData(grid: Grid, taken: Grid, codewords: number[]): void {
  const size = grid.length;
  let i = 0;
  let isUp = true;
  for (let right = size - 1; right > 0; right -= 2, isUp = !isUp) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const y = isUp ? size - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (taken[y]![x]) continue;
        grid[y]![x] = bit(codewords[i >> 3] ?? 0, 7 - (i & 7));
        i++;
      }
    }
  }
}

/** How hard the picture is to read; the mask with the lowest value is used. */
function penalty(grid: Grid): number {
  const size = grid.length;
  let points = 0;
  const lines = [...grid, ...grid.map((_, x) => grid.map((row) => row[x]!))];
  for (const line of lines) {
    let run = 0;
    line.forEach((dark, i) => {
      run = dark === line[i - 1] ? run + 1 : 1;
      if (run === 5) points += 3;
      else if (run > 5) points++;
    });
    // Looks like a finder: 1 1 3 1 1 with four light modules on one side. Outside of the picture everything is light.
    const text = `0000${line.map(Number).join('')}0000`;
    for (let i = 0; i + 11 <= text.length; i++) if (['10111010000', '00001011101'].includes(text.slice(i, i + 11))) points += 40;
  }
  for (let y = 1; y < size; y++) for (let x = 1; x < size; x++) if (new Set([grid[y]![x], grid[y]![x - 1], grid[y - 1]![x], grid[y - 1]![x - 1]]).size === 1) points += 3;
  const dark = grid.flat().filter(Boolean).length / size ** 2;
  return points + Math.floor(Math.abs(dark * 100 - 50) / 5) * 10;
}

/** Rows of modules, true = dark, without the quiet zone. Null when the text is longer than 213 bytes. */
export function qrCode(text: string): Grid | null {
  const bytes = new TextEncoder().encode(text);
  for (const [i, form] of VERSIONS.entries()) {
    const [total, degree, count] = form;
    const data = dataOf(bytes, i + 1, total - degree * count);
    if (!data) continue;
    const { grid, taken } = frame(i + 1);
    setData(grid, taken, interleave(data, form));
    const masked = MASKS.map((isTurned, mask) => {
      const next = grid.map((row, y) => row.map((dark, x) => dark !== (!taken[y]![x] && isTurned(x, y))));
      setFormat(mask, next.length, (x, y, dark) => (next[y]![x] = dark));
      return { next, points: penalty(next) };
    });
    return masked.reduce((best, other) => (other.points < best.points ? other : best)).next;
  }
  return null;
}
