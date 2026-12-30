import type { ReactNode } from 'react';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { MediaImage } from '@/components/ui/media-image';

interface PageHeroProps {
  /** Breadcrumb trail without Home; the last one is this page. */
  crumbs: { name: string; url: string }[];
  title: ReactNode;
  text?: ReactNode;
  picture?: { src: string; width: number; height: number };
  /** Below the text: search field, chips, buttons. */
  children?: ReactNode;
}

/** Lilac band with breadcrumbs, the h1 and artwork, on top of every content page. */
export function PageHero({ crumbs, title, text, picture, children }: PageHeroProps) {
  return (
    <header className="overflow-hidden bg-[radial-gradient(40%_120%_at_85%_40%,var(--p-dcd0fd,#dcd0fd)_0%,transparent_100%),linear-gradient(100deg,var(--p-f3eefe,#f3eefe),var(--p-f8f5ff,#f8f5ff)_45%,var(--p-e6edfe,#e6edfe))]">
      <div className="container-page relative">
        <div className={picture ? 'pt-4 pb-6 sm:pb-8 md:max-w-[60%]' : 'pt-4 pb-6 sm:pb-8'}>
          <Breadcrumbs items={crumbs} />
          <h1 className="mt-4 text-[28px] leading-tight font-extrabold text-ink-950 sm:text-4xl">{title}</h1>
          {text && <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-pretty text-ink-600 sm:text-base">{text}</p>}
          {children && <div className="mt-5 empty:hidden">{children}</div>}
        </div>
        {picture && (
          <MediaImage src={picture.src} alt="" width={picture.width} height={picture.height} sizes="380px" className="absolute right-6 bottom-0 h-[92%] max-h-56 w-auto max-w-[36%] object-contain object-right-bottom max-md:hidden" />
        )}
      </div>
    </header>
  );
}
