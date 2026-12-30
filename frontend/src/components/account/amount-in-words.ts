const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const UNITS = [
  [1e7, 'Crore'],
  [1e5, 'Lakh'],
  [1e3, 'Thousand'],
  [100, 'Hundred'],
] as const;

function words(n: number): string {
  if (n < 20) return ONES[n] ?? '';
  if (n < 100) return `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
  for (const [size, name] of UNITS) {
    if (n >= size) return `${words(Math.floor(n / size))} ${name} ${words(n % size)}`.trim();
  }
  return '';
}

/** 1248.5 → "Rupees One Thousand Two Hundred Forty Eight and Fifty Paise Only" */
export function amountInWords(amount: number): string {
  const paise = Math.round(amount * 100);
  const [rupees, rest] = [Math.floor(paise / 100), paise % 100];
  return `Rupees ${words(rupees) || 'Zero'}${rest ? ` and ${words(rest)} Paise` : ''} Only`;
}
