'use client';

import { ChevronLeft, ChevronRight, Expand, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useFeatureHere } from '@/components/providers/features';
import { Button, IconButton } from '@/components/ui/button';
import { MediaImage } from '@/components/ui/media-image';
import { Modal } from '@/components/ui/overlay';
import { cn } from '@/lib/cn';

export interface GalleryImage {
  path: string | null;
  alt: string | null;
}

const SWIPE = 45;

/** Main picture with hover zoom, thumbnails and a full-screen view. Arrow keys and swipes change the picture. */
export function Gallery({ images, name, children }: { images: GalleryImage[]; name: string; children?: ReactNode }) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [large, setLarge] = useState(false);
  const picture = useRef<HTMLSpanElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const swiped = useRef(false);
  const many = images.length > 1;
  const canZoom = useFeatureHere('image_zoom');
  const current = images[index] ?? { path: null, alt: null };
  const Frame = canZoom ? 'button' : 'div';
  const alt = (i: number) => images[i]?.alt ?? `${name}${many ? `, picture ${i + 1}` : ''}`;
  const move = (by: number) => {
    setIndex((i) => (i + by + images.length) % images.length);
    setLarge(false);
  };

  useEffect(() => {
    const box = frame.current;
    if (large && box) box.scrollTo((box.scrollWidth - box.clientWidth) / 2, (box.scrollHeight - box.clientHeight) / 2);
  }, [large]);

  function onKeyDown(e: KeyboardEvent) {
    if (!many || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    move(e.key === 'ArrowLeft' ? -1 : 1);
  }
  function zoom(e: PointerEvent<HTMLElement>) {
    if (!canZoom || e.pointerType !== 'mouse' || !picture.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    picture.current.style.transformOrigin = `${((e.clientX - box.left) / box.width) * 100}% ${((e.clientY - box.top) / box.height) * 100}%`;
    picture.current.style.transform = 'scale(2.1)';
  }
  const resetZoom = () => {
    if (picture.current) picture.current.style.transform = '';
  };

  const thumbs = (size: string) => (
    <ul className="scrollbar-none flex gap-2.5 overflow-x-auto p-1">
      {images.map((image, i) => (
        <li key={`${image.path}-${i}`} className="shrink-0">
          <button
            type="button"
            aria-label={`Show picture ${i + 1} of ${images.length}`}
            aria-current={i === index || undefined}
            onClick={() => {
              setIndex(i);
              setLarge(false);
            }}
            className={cn('block overflow-hidden rounded-xl border-2 bg-white p-1 transition-colors', size, i === index ? 'border-brand-600' : 'border-line hover:border-brand-300')}
          >
            <MediaImage src={image.path} alt="" width={80} height={80} className="size-full object-contain" />
          </button>
        </li>
      ))}
    </ul>
  );
  const arrows = many && (
    <>
      <IconButton data-fast-clicks variant="float" label="Previous picture" icon={<ChevronLeft size={20} />} onClick={() => move(-1)} className="absolute top-1/2 left-3 z-10 -translate-y-1/2" />
      <IconButton data-fast-clicks variant="float" label="Next picture" icon={<ChevronRight size={20} />} onClick={() => move(1)} className="absolute top-1/2 right-3 z-10 -translate-y-1/2" />
    </>
  );

  return (
    <div data-gallery-box role="group" aria-label="Product pictures" onKeyDown={onKeyDown}>
      <div className="relative overflow-hidden rounded-2xl border border-line bg-white">
        <Frame
          {...(canZoom && { type: 'button', 'aria-label': 'Open the large picture', onClick: () => !swiped.current && setOpen(true) })}
          onPointerMove={zoom}
          onPointerLeave={resetZoom}
          onTouchStart={(e) => {
            start.current = e.touches[0]?.clientX ?? null;
            swiped.current = false;
          }}
          onTouchEnd={(e) => {
            const distance = (e.changedTouches[0]?.clientX ?? 0) - (start.current ?? 0);
            if (!many || start.current === null || Math.abs(distance) < SWIPE) return;
            swiped.current = true;
            move(distance > 0 ? -1 : 1);
          }}
          className={cn('block w-full overflow-hidden focus-visible:-outline-offset-4', canZoom && 'cursor-zoom-in')}
        >
          <span ref={picture} className="block transition-transform duration-200 ease-out">
            <MediaImage
              src={current.path}
              alt={alt(index)}
              width={800}
              height={800}
              sizes="(min-width: 1280px) 460px, (min-width: 1024px) 44vw, 100vw"
              preload={index === 0}
              className="aspect-square w-full object-contain p-5 max-lg:max-h-[52vh] sm:p-8"
            />
          </span>
        </Frame>
        {children && <div className="pointer-events-none absolute top-3 left-3 flex flex-col items-start gap-1.5">{children}</div>}
        {canZoom && (
          <span aria-hidden className="pointer-events-none absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-ink-600 shadow-card">
            <Expand size={13} /> <span className="max-lg:hidden">Hover to zoom, click to enlarge</span>
            <span className="lg:hidden">Tap to enlarge</span>
          </span>
        )}
        {arrows}
      </div>
      <div data-thumbs className="mt-2">{thumbs('size-16 sm:size-20')}</div>

      <Modal open={open} onClose={() => setOpen(false)} title={name} size="xl">
        <div className="relative">
          <div ref={frame} className="h-[56dvh] overflow-auto rounded-xl bg-white">
            <button type="button" aria-label={large ? 'Zoom out' : 'Zoom in'} onClick={() => setLarge(!large)} className={cn('flex min-h-full items-center justify-center', large ? 'w-[200%] cursor-zoom-out' : 'h-full w-full cursor-zoom-in')}>
              <MediaImage src={current.path} alt={alt(index)} width={1280} height={1280} sizes="(min-width: 1024px) 1000px, 100vw" className={cn('object-contain', large ? 'h-auto w-full' : 'h-full w-full')} />
            </button>
          </div>
          {arrows}
        </div>
        <div className="mt-4 flex items-center justify-between gap-4">
          <div className="min-w-0">{thumbs('size-14 sm:size-16')}</div>
          <Button variant="outline" size="sm" icon={large ? <ZoomOut size={16} /> : <ZoomIn size={16} />} onClick={() => setLarge(!large)}>
            {large ? 'Zoom out' : 'Zoom in'}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
