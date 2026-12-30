import type { SiteSettings } from '@/types/api';

const NAMES: Record<SiteSettings['payment_methods'][number], string> = { upi: 'UPI', cards: 'card', netbanking: 'net banking', wallets: 'wallet', paylater: 'pay later', emi: 'EMI' };

/** "Secure payment by UPI, card or net banking": only what is switched on in the payment settings. */
export function paymentPromise({ payment_methods: methods = [], cod_enabled }: Pick<SiteSettings, 'payment_methods' | 'cod_enabled'>, isDigital: boolean): string | null {
  const names = methods.map((method) => NAMES[method]);
  const last = names.pop();
  if (last) return `Secure payment by ${names.length ? `${names.join(', ')} or ` : ''}${last}`;
  return cod_enabled && !isDigital ? 'Pay in cash when it arrives' : null;
}
