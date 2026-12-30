import { CopyButton } from '@/components/ui/copy-button';
import { SOCIALS } from '@/components/store/brand-icons';
import { cn } from '@/lib/cn';

const TARGETS: { key: string; name: string; href: (url: string, title: string) => string }[] = [
  { key: 'facebook', name: 'Facebook', href: (url) => `https://www.facebook.com/sharer/sharer.php?u=${url}` },
  { key: 'x', name: 'X', href: (url, title) => `https://x.com/intent/post?url=${url}&text=${title}` },
  { key: 'linkedin', name: 'LinkedIn', href: (url) => `https://www.linkedin.com/sharing/share-offsite/?url=${url}` },
];

export function ShareLinks({ url, title }: { url: string; title: string }) {
  const [link, text] = [encodeURIComponent(url), encodeURIComponent(title)];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-sm font-semibold text-ink-900">Share</span>
      <a
        href={`https://wa.me/?text=${text}%20${link}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-10 items-center rounded-full bg-[#0b7a43] px-4 text-[13px] font-semibold text-white transition hover:brightness-110"
      >
        WhatsApp
      </a>
      {TARGETS.map(({ key, name, href }) => {
        const social = SOCIALS.find((s) => s.key === key);
        return (
          <a key={key} href={href(link, text)} target="_blank" rel="noopener noreferrer" aria-label={`Share on ${name}`} className={cn('flex size-10 items-center justify-center rounded-full text-white transition hover:brightness-110', social?.className)}>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-5">
              <path d={social?.path} />
            </svg>
          </a>
        );
      })}
      <CopyButton text={url} label="Copy link" className="min-h-10" />
    </div>
  );
}
