'use client';

import useEmblaCarousel from 'embla-carousel-react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { Children, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { IconButton } from './button';

interface SharedProps {
  /** Accessible name, e.g. "Bestselling books". */
  label: string;
  children: ReactNode;
  /** Milliseconds per slide. Pauses on hover and focus, stops for reduced motion, and shows a pause button. */
  autoplay?: number;
  arrows?: boolean;
  /** Extra classes for each arrow, to move them in or out. */
  arrowClass?: string;
  dots?: boolean;
  dotsClass?: string;
  /** Slides so light that their dots have to be dark. */
  darkDots?: boolean[];
  className?: string;
}

interface FrameProps extends SharedProps {
  index: number;
  count: number;
  prev: boolean;
  next: boolean;
  onMove: (by: -1 | 1) => void;
  onGo: (index: number) => void;
}

/** Arrows, dots, keys and autoplay around the slides, whatever moves them. */
function Frame({ label, children, autoplay, arrows = true, arrowClass, dots, dotsClass, darkDots, className, index, count, prev, next, onMove, onGo }: FrameProps) {
  const t = useT();
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const many = count > 1;

  useEffect(() => {
    if (!autoplay || paused || hovered || !many || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => !document.hidden && onMove(1), autoplay);
    return () => clearInterval(timer);
  }, [autoplay, paused, hovered, many, index, onMove]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.target instanceof HTMLInputElement) return;
    e.preventDefault();
    onMove(e.key === 'ArrowLeft' ? -1 : 1);
  }

  const arrow = 'absolute top-1/2 z-10 -translate-y-1/2 disabled:invisible';
  const dark = darkDots?.[index];
  const pause = (size: number, classes: string) => (
    <button type="button" aria-label={paused ? 'Play slides' : 'Pause slides'} onClick={() => setPaused(!paused)} className={cn('flex size-6 items-center justify-center', classes)}>
      {paused ? <Play size={size} fill="currentColor" /> : <Pause size={size} fill="currentColor" />}
    </button>
  );
  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className={cn('relative', className)}
    >
      {children}
      {arrows && many && (
        <>
          <IconButton data-fast-clicks variant="float" label={t('common.previous')} icon={<ChevronLeft size={20} />} disabled={!prev} onClick={() => onMove(-1)} className={cn(arrow, 'left-1 max-sm:hidden', arrowClass)} />
          <IconButton data-fast-clicks variant="float" label={t('common.next')} icon={<ChevronRight size={20} />} disabled={!next} onClick={() => onMove(1)} className={cn(arrow, 'right-1 max-sm:hidden', arrowClass)} />
        </>
      )}
      {dots && many && (
        <div className={cn('flex items-center justify-center gap-0.5', dotsClass)}>
          {Array.from({ length: count }, (_, i) => (
            <button key={i} type="button" aria-label={`Slide ${i + 1}`} aria-current={i === index || undefined} onClick={() => onGo(i)} className="flex h-6 items-center px-1">
              <span className={cn('block h-2 rounded-full transition-all', dark ? 'bg-ink-950' : 'bg-white', i === index ? 'w-3.5' : 'w-2 opacity-50 hover:opacity-80')} />
            </button>
          ))}
          {autoplay && pause(13, dark ? 'text-ink-950/80 hover:text-ink-950' : 'text-white/80 hover:text-white')}
        </div>
      )}
      {!dots && autoplay && many && <div className="mt-1 flex justify-center">{pause(13, 'rounded-full bg-brand-50 text-brand-700 hover:bg-brand-100')}</div>}
    </section>
  );
}

interface CarouselProps extends SharedProps {
  /** Width of one slide: "basis-full", "basis-1/2 lg:basis-1/6", "basis-[200px]". */
  slideClass?: string;
  /** Space between slides in px. */
  gap?: number;
  loop?: boolean;
}

/** Slides in a row: swipe, arrow buttons, dots and Left/Right keys. Server HTML holds every slide. */
export function Carousel({ children, slideClass = 'basis-full', gap = 12, loop, ...frame }: CarouselProps) {
  const [viewport, embla] = useEmblaCarousel({ loop, align: 'start', slidesToScroll: 'auto', containScroll: 'trimSnaps' });
  const [state, setState] = useState({ index: 0, count: 0, prev: false, next: false });

  useEffect(() => {
    if (!embla) return;
    const update = () => setState({ index: embla.selectedScrollSnap(), count: embla.scrollSnapList().length, prev: embla.canScrollPrev(), next: embla.canScrollNext() });
    update();
    embla.on('select', update).on('reInit', update);
    return () => void embla.off('select', update).off('reInit', update);
  }, [embla]);

  const move = useCallback((by: -1 | 1) => (by < 0 ? embla?.scrollPrev() : embla?.scrollNext()), [embla]);
  return (
    <Frame {...frame} {...state} onMove={move} onGo={(i) => embla?.scrollTo(i)}>
      <div ref={viewport} className="-my-2 overflow-hidden py-2">
        <div data-rail={slideClass === 'basis-full' ? undefined : ''} className="flex touch-pan-y" style={{ marginLeft: -gap }}>
          {Children.map(children, (child, i) => (
            <div role="group" aria-roledescription="slide" aria-label={`${i + 1}`} className={cn('min-w-0 shrink-0 grow-0', slideClass)} style={{ paddingLeft: gap }}>
              {child}
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

const SWIPE_PX = 40;

/** Slides on top of each other that fade or zoom into the next one. */
export function SlideStack({ children, transition, ...frame }: SharedProps & { transition: 'fade' | 'zoom' }) {
  const slides = Children.toArray(children);
  const [index, setIndex] = useState(0);
  // Pictures of the hidden slides wait until the page has loaded, so that they do not compete with the first one.
  const [ready, setReady] = useState(false);
  const from = useRef<number | null>(null);

  useEffect(() => {
    if (document.readyState === 'complete') {
      const timer = setTimeout(() => setReady(true));
      return () => clearTimeout(timer);
    }
    const onLoad = () => setReady(true);
    window.addEventListener('load', onLoad);
    return () => window.removeEventListener('load', onLoad);
  }, []);

  const count = slides.length;
  const go = useCallback((to: number) => {
    setReady(true);
    setIndex((to + count) % count);
  }, [count]);
  const move = useCallback((by: -1 | 1) => go(index + by), [go, index]);
  const at = Math.min(index, count - 1);
  return (
    <Frame {...frame} index={at} count={count} prev next onMove={move} onGo={go}>
      <div
        className="grid touch-pan-y overflow-hidden"
        onPointerDown={(e) => (from.current = e.pointerType === 'mouse' ? null : e.clientX)}
        onPointerUp={(e) => {
          const distance = from.current === null ? 0 : e.clientX - from.current;
          from.current = null;
          if (Math.abs(distance) > SWIPE_PX) move(distance > 0 ? -1 : 1);
        }}
      >
        {slides.map((slide, i) => (
          <div key={i} role="group" aria-roledescription="slide" aria-label={`${i + 1}`} inert={i !== at} data-stack={transition} data-active={i === at || undefined} className={cn('min-w-0 [grid-area:1/1]', !ready && i !== at && 'hidden')}>
            {slide}
          </div>
        ))}
      </div>
    </Frame>
  );
}
