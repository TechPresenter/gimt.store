'use client';

import { Globe } from 'lucide-react';
import { useState } from 'react';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { readable } from '../shared';
import { cutTo, DESCRIPTION_MAX, descriptionWidth, TITLE_MAX, titleWidth } from '@/lib/text-width';

const DEFAULT_IMAGE = '/images/brand/og-default.jpg';
const LOOKS = [
  { value: 'desktop', label: 'Google' },
  { value: 'phone', label: 'Google on a phone' },
  { value: 'social', label: 'WhatsApp & Facebook' },
] as const;

interface PreviewProps {
  store: string;
  path: string;
  title: string | null;
  description: string | null;
  image: string | null;
}

/** How a page looks in search results and when somebody shares it. */
export function Previews(props: PreviewProps) {
  const [look, setLook] = useState<(typeof LOOKS)[number]['value']>('desktop');
  return (
    <div>
      <div role="group" aria-label="Preview" className="mb-3 flex flex-wrap gap-1.5">
        {LOOKS.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={look === value} onClick={() => setLook(value)} className={cn('min-h-8 rounded-full border px-3 text-[13px] font-medium', look === value ? 'border-brand-600 bg-brand-600 text-on-brand' : 'border-line bg-surface text-ink-600 hover:border-brand-300')}>
            {label}
          </button>
        ))}
      </div>
      {look === 'social' ? <Shared {...props} /> : <Google {...props} isPhone={look === 'phone'} />}
    </div>
  );
}

function Google({ store, path, title, description, isPhone }: PreviewProps & { isPhone: boolean }) {
  const place = readable(path).split('/').filter(Boolean).map((part) => ` › ${part}`);
  const heading = title || 'Written by the page itself';
  const text = description || 'Without a description Google picks a sentence from the page.';
  return (
    <div className={cn('rounded-xl border border-line bg-surface p-4 font-[Arial,sans-serif]', isPhone && 'max-w-90')}>
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-tile-7 text-ink-600">
          <Globe size={15} />
        </span>
        <p className="min-w-0 text-xs leading-tight text-[#4d5156]">
          <span className="block text-sm text-[#202124]">{store}</span>
          <span className="block truncate">
            {location.host}
            {place}
          </span>
        </p>
      </div>
      <p className={cn('mt-2 text-[20px] leading-snug break-words text-[#1a0dab]', isPhone && 'line-clamp-2')}>{isPhone ? heading : cutTo(heading, TITLE_MAX, titleWidth)}</p>
      <p className={cn('mt-1 text-sm leading-snug break-words text-[#4d5156]', isPhone && 'line-clamp-3')}>{isPhone ? text : cutTo(text, DESCRIPTION_MAX, descriptionWidth)}</p>
    </div>
  );
}

const Shared = ({ title, description, image }: PreviewProps) => (
  <div className="max-w-md overflow-hidden rounded-xl border border-line bg-[#f0f2f5]">
    <div className="relative aspect-[1200/630] bg-surface">
      <MediaImage src={image ?? DEFAULT_IMAGE} alt="" fill sizes="448px" className="object-contain" />
    </div>
    <div className="px-3.5 py-2.5">
      <p className="truncate text-xs text-ink-500 uppercase">{location.host}</p>
      <p className="line-clamp-2 font-semibold text-ink-900">{title || 'Written by the page itself'}</p>
      {description && <p className="line-clamp-1 text-[13px] text-ink-600">{description}</p>}
    </div>
  </div>
);
