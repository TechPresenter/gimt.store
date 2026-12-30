'use client';

import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import type { SearchSuggest } from '@/types/api';
import { Input } from '@/components/ui/input';
import { MediaImage } from '@/components/ui/media-image';
import { api, isAbort } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/format';

type Suggestion = SearchSuggest['products'][number];

interface ProductLookupProps {
  value: string;
  /** The chosen product, or null when the text was typed freely. */
  onChange: (text: string, productId: number | null) => void;
  name: string;
  placeholder?: string;
}

/** Text field that suggests products of the store; anything else can be typed as well. */
export function ProductLookup({ value, onChange, name, placeholder }: ProductLookupProps) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(-1);
  const q = query.trim();

  useEffect(() => {
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api
        .get<SearchSuggest>('/search/suggest', { query: { q }, signal: controller.signal })
        .then(({ products }) => {
          setFound(products.slice(0, 6));
          setActive(-1);
        })
        // Suggestions are optional: the typed text is sent as it is.
        .catch((error: unknown) => !isAbort(error) && setFound([]));
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const open = q.length >= 2 && found.length > 0;
  const close = () => {
    setQuery('');
    setFound([]);
  };

  function choose(product: Suggestion) {
    onChange(product.name, product.id);
    close();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((at) => (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length);
    } else if (e.key === 'Enter' && found[active]) {
      e.preventDefault();
      choose(found[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  }

  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && close()}>
      <Input
        name={name}
        value={value}
        maxLength={255}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        onChange={(e) => {
          onChange(e.target.value, null);
          setQuery(e.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label="Matching products" className="absolute top-full left-0 z-20 mt-1 w-full min-w-[min(20rem,calc(100vw-66px))] overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-pop">
          {found.map((product, i) => (
            <li
              key={product.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Keeps the focus in the field, so its blur does not close the list before the click.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(product)}
              onMouseMove={() => setActive(i)}
              className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 px-3 py-1.5', i === active && 'bg-brand-50')}
            >
              <MediaImage src={product.image} alt="" width={36} height={36} className="size-9 shrink-0 object-contain" />
              <span className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-snug font-medium text-ink-900">{product.name}</span>
              <span className="shrink-0 text-[13px] font-bold text-ink-950">{inr(product.price)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
