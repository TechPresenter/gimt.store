'use client';

import { ChevronDown, Search, Star } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import type { FacetOption } from '@/types/api';
import { Feature } from '@/components/providers/features';
import { Checkbox } from '@/components/ui/choice';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { inr, number } from '@/lib/format';
import { useListing } from './listing-context';
import { DISCOUNTS, GROUPS, RATINGS, splitSlugs } from './listing-query';

const SHOWN = 7;
const SEARCH_FROM = 11;
const PRICE_DELAY = 450;

/** All filters of a listing: in the side column on desktop, in a drawer on phones. */
export function FilterPanel() {
  const { query, facets, mains, hidden, patch, toggle } = useListing();
  const categories = useMemo(() => [...mains, ...facets.categories], [mains, facets]);
  const groups = GROUPS.filter(({ key, facet }) => !hidden.includes(key) && (facets[facet].length > 1 || query[key]));
  const [first, ...rest] = groups.map(({ key, facet, title }, i) => (
    <Group key={key} title={title} count={splitSlugs(query[key]).length} open={i < 3 || !!query[key]}>
      <OptionList title={title} options={key === 'category' ? categories : facets[facet]} selected={splitSlugs(query[key])} onToggle={(slug) => toggle(key, slug)} />
    </Group>
  ));

  return (
    <div className="divide-y divide-line">
      {first}
      {facets.price.max > facets.price.min && (
        <Group title="Price" count={query.min_price || query.max_price ? 1 : 0} open>
          <PriceFilter />
        </Group>
      )}
      {rest}
      {!hidden.includes('type') && facets.types.length > 1 && (
        <Group title="Format" count={query.type ? 1 : 0} open>
          <ChoiceList
            title="Format"
            any="All formats"
            value={query.type}
            onChange={(type) => patch({ type: type as 'physical' | 'digital' | undefined })}
            options={facets.types.map((o) => ({ value: o.slug, label: o.name, note: number(o.count) }))}
          />
        </Group>
      )}
      {(facets.has_ratings || query.min_rating) && (
        <Feature name="reviews">
          <Group title="Customer rating" count={query.min_rating ? 1 : 0} open={!!query.min_rating}>
            <ChoiceList
              title="Customer rating"
              any="Any rating"
              value={query.min_rating}
              onChange={(min_rating) => patch({ min_rating })}
              options={RATINGS.map((value) => ({
                value,
                label: (
                  <span className="flex items-center gap-1">
                    {value} <Star size={14} aria-label="stars" className="fill-star text-star" /> & above
                  </span>
                ),
              }))}
            />
          </Group>
        </Feature>
      )}
      <Group title="Discount" count={query.min_discount ? 1 : 0} open={!!query.min_discount}>
        <ChoiceList title="Discount" any="Any discount" value={query.min_discount} onChange={(min_discount) => patch({ min_discount })} options={DISCOUNTS.map((value) => ({ value, label: `${value}% off or more` }))} />
      </Group>
      <Group title="Availability" count={(query.in_stock ? 1 : 0) + (query.is_combo ? 1 : 0)} open>
        <Checkbox label="In stock only" checked={!!query.in_stock} onChange={() => patch({ in_stock: query.in_stock ? undefined : '1' })} />
        {!hidden.includes('is_combo') && <Checkbox label="Combo packs only" checked={!!query.is_combo} onChange={() => patch({ is_combo: query.is_combo ? undefined : '1' })} />}
      </Group>
    </div>
  );
}

/** `open` is only the start: afterwards the visitor decides, whatever is ticked inside. */
function Group({ title, count, open, children }: { title: string; count: number; open: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(open);
  return (
    <details open={shown} onToggle={(e) => setShown(e.currentTarget.open)} className="accordion-item group">
      <summary className="flex min-h-11 list-none items-center gap-2 py-2 text-sm font-semibold text-ink-900 hover:text-brand-700 [&::-webkit-details-marker]:hidden">
        {title}
        {count > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-on-brand">{count}</span>}
        <ChevronDown size={17} aria-hidden className="ml-auto shrink-0 text-ink-500 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="pb-3.5">{children}</div>
    </details>
  );
}

interface OptionListProps {
  title: string;
  options: (Omit<FacetOption, 'count'> & { count?: number })[];
  selected: string[];
  onToggle: (slug: string) => void;
}

function OptionList({ title, options, selected, onToggle }: OptionListProps) {
  const [term, setTerm] = useState('');
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const used = useRef(false);
  // A ticked main category moves above its subcategories: keyboard focus goes to the group title, not to the top of the page.
  useEffect(() => {
    if (used.current && document.activeElement === document.body) list.current?.closest('details')?.querySelector('summary')?.focus({ preventScroll: true });
    used.current = false;
  }, [options]);
  const words = term.trim().toLowerCase();
  const matches = words ? options.filter((o) => o.name.toLowerCase().includes(words)) : options;
  const visible = all || words ? matches : matches.filter((o, i) => i < SHOWN || selected.includes(o.slug));
  const more = matches.length - visible.length;
  const choose = (slug: string) => {
    used.current = true;
    onToggle(slug);
  };

  return (
    <>
      {options.length >= SEARCH_FROM && (
        <Input type="search" value={term} onChange={(e) => setTerm(e.target.value)} aria-label={`Search in ${title}`} placeholder={`Search ${title.toLowerCase()}`} leading={<Search size={15} />} className="mb-1.5 [&_input]:h-9 [&_input]:md:text-[13px]" />
      )}
      <ul ref={list} className={cn(all && 'max-h-72 overflow-y-auto overscroll-contain pr-1')}>
        {visible.map((o) => (
          <li key={o.slug}>
            <Checkbox label={o.name} note={o.count === undefined ? undefined : number(o.count)} checked={selected.includes(o.slug)} onChange={() => choose(o.slug)} />
          </li>
        ))}
      </ul>
      {!matches.length && <p className="py-2 text-[13px] text-ink-500">Nothing here matches “{term}”.</p>}
      {(more > 0 || (all && options.length > SHOWN)) && !words && (
        <button type="button" onClick={() => setAll(!all)} className="mt-1 min-h-8 text-[13px] font-semibold text-brand-700 hover:underline">
          {all ? 'Show less' : `Show ${more} more`}
        </button>
      )}
    </>
  );
}

interface ChoiceListProps {
  title: string;
  /** Label of the choice that removes the filter. */
  any: string;
  value: string | undefined;
  options: { value: string; label: ReactNode; note?: string }[];
  onChange: (value: string | undefined) => void;
}

function ChoiceList({ title, any, value, options, onChange }: ChoiceListProps) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{title}</legend>
      {[{ value: '', label: any, note: undefined }, ...options].map((o) => (
        <label key={o.value} className="group/choice flex min-h-9 items-center gap-2.5 text-sm text-ink-600 hover:text-ink-900">
          <input
            type="radio"
            name={name}
            checked={(value ?? '') === o.value}
            onChange={() => onChange(o.value || undefined)}
            className="size-[18px] shrink-0 appearance-none rounded-full border border-ink-500/50 bg-surface transition-colors group-hover/choice:border-brand-500 checked:border-[5px] checked:border-brand-600"
          />
          <span className="min-w-0 flex-1">{o.label}</span>
          {o.note && <span className="shrink-0 text-xs text-ink-500">{o.note}</span>}
        </label>
      ))}
    </fieldset>
  );
}

const STEPS = 100;
const THUMB =
  'pointer-events-none absolute inset-0 h-full w-full appearance-none bg-transparent outline-none ' +
  '[&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-brand-600 [&::-webkit-slider-thumb]:bg-surface [&::-webkit-slider-thumb]:shadow-card ' +
  '[&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-brand-600 [&::-moz-range-thumb]:bg-surface ' +
  'focus-visible:[&::-webkit-slider-thumb]:ring-4 focus-visible:[&::-webkit-slider-thumb]:ring-brand-500/30 focus-visible:[&::-moz-range-thumb]:ring-4 focus-visible:[&::-moz-range-thumb]:ring-brand-500/30';

function PriceFilter() {
  const { query, facets, patch } = useListing();
  const { min, max } = facets.price;
  const chosen = `${query.min_price ?? ''}-${query.max_price ?? ''}`;
  const [range, setRange] = useState({ min: query.min_price ?? '', max: query.max_price ?? '' });
  // Thumb positions while they are moved. Worked out from the rounded price they would snap back and stick.
  const [steps, setSteps] = useState<{ min?: number; max?: number }>({});
  const [seen, setSeen] = useState(chosen);
  if (seen !== chosen) {
    setSeen(chosen);
    if (chosen !== `${range.min}-${range.max}`) {
      setRange({ min: query.min_price ?? '', max: query.max_price ?? '' });
      setSteps({});
    }
  }

  // Most prices are near the low end, so the slider moves in small amounts there and in big ones at the top.
  const toPrice = (step: number) => {
    const price = min + (max - min) * (step / STEPS) ** 2;
    const round = price < 500 ? 10 : price < 5000 ? 50 : 500;
    return step === 0 ? min : step === STEPS ? max : Math.min(max, Math.max(min, Math.round(price / round) * round));
  };
  const toStep = (price: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, (price - min) / (max - min)))) * STEPS);
  const low = steps.min ?? toStep(Number(range.min || min));
  const high = steps.max ?? toStep(Number(range.max || max));

  const typed = `${range.min}-${range.max}`;
  useEffect(() => {
    if (typed === chosen) return;
    const timer = setTimeout(() => {
      const [a, b] = [range.min, range.max].map((v) => (v ? String(Number(v)) : undefined));
      const swap = a !== undefined && b !== undefined && Number(a) > Number(b);
      patch({ min_price: swap ? b : a, max_price: swap ? a : b });
    }, PRICE_DELAY);
    return () => clearTimeout(timer);
  }, [typed, chosen, range, patch]);

  const field = (key: 'min' | 'max', label: string) => (
    <Input
      inputMode="numeric"
      aria-label={label}
      placeholder={String(key === 'min' ? min : max)}
      value={range[key]}
      onChange={(e) => {
        setRange({ ...range, [key]: e.target.value.replace(/\D/g, '').slice(0, 6) });
        setSteps({});
      }}
      leading={<span className="text-[13px]">₹</span>}
      className="flex-1 [&_input]:h-9 [&_input]:pr-2 [&_input]:pl-7 [&_input]:md:text-[13px]"
    />
  );
  const slider = (key: 'min' | 'max', step: number, label: string, change: (step: number) => number) => (
    <input
      type="range"
      min={0}
      max={STEPS}
      value={step}
      aria-label={label}
      aria-valuetext={inr(toPrice(step))}
      onChange={(e) => {
        const next = change(Number(e.target.value));
        const price = toPrice(next);
        setSteps({ ...steps, [key]: next });
        setRange({ ...range, [key]: price === (key === 'min' ? min : max) ? '' : String(price) });
      }}
      // Where the thumbs meet, the one that still has room to move lies on top.
      className={cn(THUMB, key === 'min' && low >= STEPS / 2 && 'z-10')}
    />
  );

  return (
    <>
      <div className="relative mx-0.5 mt-1 mb-3 h-6">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-brand-100" />
        <div className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-brand-600" style={{ left: `${low}%`, right: `${100 - high}%` }} />
        {slider('min', low, 'Lowest price', (step) => Math.min(step, high - 1))}
        {slider('max', high, 'Highest price', (step) => Math.max(step, low + 1))}
      </div>
      <div className="flex items-center gap-2">
        {field('min', 'Lowest price in rupees')}
        <span className="text-[13px] text-ink-500">to</span>
        {field('max', 'Highest price in rupees')}
      </div>
    </>
  );
}
