import { Headphones, RotateCcw, ShieldCheck } from 'lucide-react';
import { SmartLink } from '@/components/ui/smart-link';
import { routes } from '@/lib/urls';

const NOTES = [
  { Icon: ShieldCheck, text: 'Your payment details are entered on our payment partner’s secure page. We never see or store them.' },
  { Icon: RotateCcw, text: 'Easy returns on eligible products.', href: routes.returnsPolicy, link: 'Returns policy' },
  { Icon: Headphones, text: 'Need help with your order?', href: routes.contact, link: 'Contact us' },
];

export function TrustNotes() {
  return (
    <ul className="space-y-2.5 px-1 text-[13px] text-ink-500">
      {NOTES.map(({ Icon, text, href, link }) => (
        <li key={text} className="flex items-start gap-2.5">
          <Icon size={17} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
          <span>
            {text}{' '}
            {href && (
              <SmartLink href={href} className="font-semibold text-brand-700 hover:underline">
                {link}
              </SmartLink>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
