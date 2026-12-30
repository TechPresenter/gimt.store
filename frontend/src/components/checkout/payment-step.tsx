import { Banknote, CreditCard } from 'lucide-react';
import type { PaymentOption } from '@/types/api';
import { MediaImage } from '@/components/ui/media-image';
import { RadioCards } from '@/components/ui/choice';
import { inr } from '@/lib/format';

const LOGOS: { name: string; method: PaymentOption['methods'][number]; src: string; width: number }[] = [
  { name: 'UPI', method: 'upi', src: '/images/payments/upi.webp', width: 342 },
  { name: 'Visa', method: 'cards', src: '/images/payments/visa.webp', width: 294 },
  { name: 'Mastercard', method: 'cards', src: '/images/payments/mastercard.webp', width: 279 },
  { name: 'RuPay', method: 'cards', src: '/images/payments/rupay.webp', width: 375 },
];

export function PaymentStep({ options, value, onChange }: { options: PaymentOption[]; value: PaymentOption['code']; onChange: (code: PaymentOption['code']) => void }) {
  return (
    <RadioCards
      legend="Payment method"
      hideLegend
      value={value}
      onChange={onChange}
      options={options.map((o) => ({
        value: o.code,
        title: o.name,
        icon: o.code === 'cod' ? <Banknote size={20} aria-hidden /> : <CreditCard size={20} aria-hidden />,
        disabled: !o.available,
        aside: o.available && o.fee > 0 ? `+ ${inr(o.fee)}` : undefined,
        description: (
          <>
            {o.available ? o.description : o.reason}
            {o.code === 'cashfree' && o.available && (
              <span className="mt-2.5 flex flex-wrap items-center gap-2 empty:hidden">
                {LOGOS.filter((logo) => o.methods.includes(logo.method)).map(({ name, src, width }) => (
                  <MediaImage key={name} src={src} alt={name} width={width} height={152} sizes="70px" className="h-6 w-auto rounded" />
                ))}
              </span>
            )}
          </>
        ),
      }))}
    />
  );
}
