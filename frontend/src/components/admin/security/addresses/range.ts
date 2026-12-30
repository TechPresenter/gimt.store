/** An address as one number, IPv4 as ::ffff:a.b.c.d; null = this is no address. */
function toNumber(address: string): bigint | null {
  const v4 = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i.exec(address);
  if (v4) {
    const parts = v4.slice(1).map(Number);
    return parts.some((part) => part > 255) ? null : parts.reduce((sum, part) => (sum << 8n) | BigInt(part), 0xffffn);
  }
  const [left = '', right] = address.split('::');
  const [head, tail] = [left, right ?? ''].map((side) => (side ? side.split(':') : [])) as [string[], string[]];
  const missing = 8 - head.length - tail.length;
  if (right === undefined ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array<string>(missing).fill('0'), ...tail];
  return groups.every((group) => /^[\da-f]{1,4}$/i.test(group)) ? groups.reduce((sum, group) => (sum << 16n) | BigInt(`0x${group}`), 0n) : null;
}

/** Is the address the one of a rule, or in its range, such as 203.0.113.0/24? The server decides; this only prepares the page. */
export function fits(address: string, range: string): boolean {
  const [start = '', length] = range.split('/');
  const [wanted, first] = [toNumber(address), toNumber(start)];
  if (wanted === null || first === null) return false;
  const bits = start.includes('.') ? 32 : 128;
  const free = BigInt(length === undefined ? 0 : Math.max(0, bits - Number(length)));
  return wanted >> free === first >> free;
}
