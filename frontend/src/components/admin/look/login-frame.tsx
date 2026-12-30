import { ArrowLeft } from 'lucide-react';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { routes } from '@/lib/urls';
import type { AdminLook } from '@/types/appearance';

/** Page around the sign-in card. With a picture of the shop's own it stands beside the card, otherwise the card is in the middle. */
export function LoginFrame({ login, logo, children }: Pick<AdminLook, 'login' | 'logo'> & { children: ReactNode }) {
  const beside = !!login.image;
  return (
    <div className={cn('relative grid min-h-dvh [background:var(--login-ground)]', beside && 'lg:grid-cols-2')}>
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60rem_40rem_at_50%_0,color-mix(in_srgb,var(--color-active)_28%,transparent),transparent)]" />
      {beside && login.image && (
        <div className="relative flex flex-col items-center justify-center gap-8 px-8 py-12 text-center text-white max-lg:hidden">
          <MediaImage src={login.image} alt="" width={960} height={720} preload className="h-auto max-h-[55vh] w-auto max-w-[min(30rem,100%)] rounded-2xl object-contain" />
          {login.text && <p className="max-w-sm text-lg">{login.text}</p>}
        </div>
      )}
      <div className="relative flex flex-col items-center justify-center px-4 py-10">
        <span className="flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3">
          {logo ? (
            <MediaImage src={logo} alt={login.title} width={440} height={104} className="h-11 w-auto max-w-56 object-contain" />
          ) : (
            <>
              <Image src="/images/brand/mark.svg" alt="" width={52} height={52} unoptimized className="size-9" />
              <span className="text-xl leading-none font-bold tracking-[-0.01em] text-[#17172f]">{login.title}</span>
            </>
          )}
        </span>
        {!beside && login.text && <p className="mt-4 max-w-sm text-center text-white/90">{login.text}</p>}
        <div className="mt-6 w-full max-w-104">{children}</div>
        <SmartLink href={routes.home} className="mt-6 inline-flex min-h-9 items-center gap-2 rounded text-sm font-medium text-white hover:underline focus-visible:outline-white">
          <ArrowLeft size={16} aria-hidden /> Back to website
        </SmartLink>
      </div>
    </div>
  );
}
