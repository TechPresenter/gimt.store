import { Mail, MessageCircle, PackageSearch, Phone, RotateCcw } from 'lucide-react';
import type { SiteSettings } from '@/types/api';
import { LinkIfLive } from '@/components/ui/live-link';
import { phoneHref, routes, whatsappHref } from '@/lib/urls';

/** Ways to reach support, from the store settings. */
export function SupportLinks({ settings, selfService }: { settings: SiteSettings; selfService?: boolean }) {
  const { support_phone, support_email, support_hours, whatsapp } = settings;
  const links = [
    ...(selfService
      ? [
          { Icon: PackageSearch, title: 'Track your order', text: 'With your order number', href: routes.trackOrder },
          { Icon: RotateCcw, title: 'Returns and refunds', text: 'How to send something back', href: routes.returnsPolicy },
        ]
      : []),
    { Icon: Phone, title: 'Call us', text: `${support_phone}\n${support_hours}`, href: phoneHref(support_phone) },
    ...(whatsapp ? [{ Icon: MessageCircle, title: 'WhatsApp', text: 'Chat with our team', href: whatsappHref(whatsapp, 'Hello GIMT.Store, I need help with') }] : []),
    { Icon: Mail, title: selfService ? 'Contact us' : 'E-mail', text: selfService ? 'Send us a message' : support_email, href: selfService ? routes.contact : `mailto:${support_email}` },
  ];
  return (
    <ul className="space-y-3">
      {links.map(({ Icon, title, text, href }) => (
        <li key={title} className="empty:hidden">
          <LinkIfLive href={href} className="group flex items-center gap-3.5 rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-brand-300 hover:shadow-lift">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 group-hover:bg-brand-600 group-hover:text-on-brand">
              <Icon size={21} aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block font-bold text-ink-950">{title}</span>
              <span className="block text-[13px] break-words whitespace-pre-line">{text}</span>
            </span>
          </LinkIfLive>
        </li>
      ))}
    </ul>
  );
}
