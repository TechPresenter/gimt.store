import { Mail, MessageCircle, Phone } from 'lucide-react';
import type { Metadata } from 'next';
import type { SiteBootstrap } from '@/types/api';
import type { MaintenanceNotice } from '@/types/appearance';
import { BackIn } from '@/components/store/closed-parts';
import { buttonClass } from '@/components/ui/button';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { themeOutput } from '@/lib/design/theme';
import { getSite } from '@/lib/site';
import { phoneHref, whatsappHref } from '@/lib/urls';

/** The copy of the settings here may be some minutes older than what the proxy knows. */
const NOTICE: MaintenanceNotice = { title: 'We will be back soon', text: 'We are making our shop better for you. Please visit us again in a little while.', until: null };
const noticeOf = ({ maintenance }: SiteBootstrap) => maintenance ?? NOTICE;

export const generateMetadata = async (): Promise<Metadata> => ({ title: noticeOf(await getSite()).title });

/** What visitors see on every address while the shop is closed. The proxy shows it, with status 503. */
export default async function ShopClosedPage() {
  const site = await getSite();
  const { settings, design } = site;
  const { title, text, until } = noticeOf(site);
  const { css, attributes } = themeOutput(design.theme);
  const { support_phone: phone, support_email: email, whatsapp } = settings;
  const isAhead = until && new Date(until).getTime() > Date.now();
  const contact = buttonClass({ variant: 'outline', size: 'lg' });
  return (
    <>
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <main {...attributes} className="relative isolate flex min-h-dvh items-center overflow-hidden bg-linear-to-br from-brand-100 via-surface to-sun-400/25 px-4 py-10">
        <span aria-hidden className="absolute -top-32 -right-24 -z-10 size-96 rounded-full bg-brand-300/40 blur-3xl" />
        <span aria-hidden className="absolute -bottom-40 -left-24 -z-10 size-[28rem] rounded-full bg-sun-400/30 blur-3xl" />
        <div className="mx-auto grid w-full max-w-5xl items-center gap-8 rounded-3xl border border-line bg-surface p-6 text-center shadow-pop sm:p-10 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:p-14 lg:text-left">
          <div>
            <MediaImage src={design.header.logo} alt={settings.store_name} width={236} height={48} preload className="mx-auto h-11 w-auto max-w-full object-contain lg:mx-0" />
            <h1 className="mt-8 text-3xl leading-tight font-extrabold text-ink-950 sm:text-4xl">{title}</h1>
            {text && <p className="mt-4 text-base leading-7 whitespace-pre-line text-ink-600">{text}</p>}
            {isAhead && until && <BackIn until={until} />}
            <p className="mt-8 text-sm font-semibold text-ink-900">Something urgent? We are still here for you.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2.5 lg:justify-start">
              {phone && (
                <SmartLink href={phoneHref(phone)} className={contact}>
                  <Phone size={18} aria-hidden /> {phone}
                </SmartLink>
              )}
              {whatsapp && (
                <SmartLink href={whatsappHref(whatsapp)} className={contact}>
                  <MessageCircle size={18} aria-hidden /> WhatsApp
                </SmartLink>
              )}
              {email && (
                <SmartLink href={`mailto:${email}`} className={contact}>
                  <Mail size={18} aria-hidden /> E-mail
                </SmartLink>
              )}
            </div>
          </div>
          <MediaImage src="/images/promo/back-to-school.webp" alt="" width={560} height={420} sizes="(min-width: 1024px) 420px, 80vw" preload className="mx-auto h-auto max-h-80 w-full max-w-md object-contain max-lg:order-first max-lg:max-h-48" />
        </div>
      </main>
    </>
  );
}
