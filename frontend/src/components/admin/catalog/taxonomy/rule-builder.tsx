'use client';

import { Plus, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Combobox } from '@/components/admin/kit/combobox';
import { Chip, ProductLine } from '@/components/admin/kit/entity-picker';
import { MoneyInput, NumberInput } from '@/components/admin/kit/inputs';
import { IconButton } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { api, errorMessage } from '@/lib/api-client';
import { number, plural } from '@/lib/format';
import type { AdminCollection } from '@/types/admin';
import type { PageMeta, ProductCard } from '@/types/api';
import type { SlugOption, SlugOptions, SlugType } from '../use-slug-options';

export type Rules = NonNullable<AdminCollection['rules']>;

const SLUG_RULES: Record<SlugType, string> = { category: 'Category', brand: 'Brand or publisher', author: 'Author', class: 'Class', exam: 'Exam', subject: 'Subject', course: 'Course', board: 'Board', language: 'Language' };
const LABELS: Record<string, string> = {
  ...SLUG_RULES,
  flag: 'Shown as',
  type: 'Kind',
  is_combo: 'Combo packs',
  max_price: 'Price up to',
  min_price: 'Price from',
  min_discount: 'Discount from',
  min_rating: 'Rating from',
  in_stock: 'Stock',
};
const FLAGS = [{ value: 'is_new', label: 'New arrivals' }, { value: 'is_bestseller', label: 'Bestsellers' }, { value: 'is_trending', label: 'Trending' }, { value: 'is_featured', label: 'Featured' }];
export const SORTS = [
  { value: 'popular', label: 'Most popular first' },
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Lowest price first' },
  { value: 'price_desc', label: 'Highest price first' },
  { value: 'rating', label: 'Best rating first' },
  { value: 'discount', label: 'Biggest discount first' },
];
const START: Record<string, string | number | boolean> = { flag: 'is_new', type: 'physical', is_combo: true, in_stock: true, max_price: 499, min_price: 100, min_discount: 20, min_rating: 4 };

interface RuleBuilderProps {
  value: Rules;
  onChange(value: Rules): void;
  options: SlugOptions | null;
  errors: Record<string, string>;
  disabled?: boolean;
}

/** Conditions of an automatic collection. All conditions have to match; several choices in one of them are alternatives. */
export function RuleBuilder({ value, onChange, options, errors, disabled }: RuleBuilderProps) {
  const used = Object.keys(value).filter((key) => key !== 'sort' && key in LABELS);
  const set = (key: string, next: string | number | boolean | null) => onChange({ ...value, [key]: next ?? '' });
  const drop = (key: string) => onChange(Object.fromEntries(Object.entries(value).filter(([other]) => other !== key)));

  function control(key: string): ReactNode {
    const current = value[key];
    if (key in SLUG_RULES) return <SlugChips type={key as SlugType} value={String(current ?? '')} onChange={(next) => set(key, next)} options={options} disabled={disabled} />;
    if (key === 'flag') return <Select value={String(current)} disabled={disabled} onChange={(e) => set(key, e.target.value)} options={FLAGS} />;
    if (key === 'type') return <Select value={String(current)} disabled={disabled} onChange={(e) => set(key, e.target.value)} options={[{ value: 'physical', label: 'Shipped products' }, { value: 'digital', label: 'E-books and downloads' }]} />;
    if (key === 'is_combo') return <p className="flex min-h-11 items-center text-sm text-ink-900">Only packs of several products</p>;
    if (key === 'in_stock') return <p className="flex min-h-11 items-center text-sm text-ink-900">Only products that can be bought now</p>;
    const amount = typeof current === 'number' ? current : null;
    if (key === 'min_price' || key === 'max_price') return <MoneyInput value={amount} disabled={disabled} onChange={(next) => set(key, next)} />;
    return <NumberInput value={amount} decimals={key === 'min_rating' ? 1 : 0} unit={key === 'min_rating' ? 'stars' : '%'} disabled={disabled} onChange={(next) => set(key, next)} />;
  }

  return (
    <div className="space-y-3">
      {used.map((key, i) => (
        <div key={key} className="flex items-start gap-2 rounded-xl border border-line p-3">
          <Field label={`${i ? 'and ' : ''}${i ? (LABELS[key] ?? key).toLowerCase() : LABELS[key]}`} error={errors[`rules.${key}`]} className="min-w-0 flex-1">
            {control(key)}
          </Field>
          {!disabled && <IconButton size="sm" label={`Remove the condition ${LABELS[key]}`} icon={<X size={16} />} onClick={() => drop(key)} />}
        </div>
      ))}
      {errors.rules && (
        <p role="alert" className="text-[13px] font-medium text-rose">
          {errors.rules}
        </p>
      )}
      {!disabled && (
        <Dropdown
          label="Add a condition"
          menuClass="max-h-72 overflow-y-auto"
          triggerClass="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] border border-brand-300 px-3.5 text-sm font-semibold text-brand-700 hover:bg-brand-50"
          trigger={
            <>
              <Plus size={16} aria-hidden /> Add condition
            </>
          }
          items={Object.keys(LABELS)
            .filter((key) => !(key in value))
            .map((key) => ({ label: LABELS[key] ?? key, onSelect: () => set(key, START[key] ?? '') }))}
        />
      )}
      <Field label="Order">
        <Select value={String(value.sort || 'popular')} disabled={disabled} onChange={(e) => set('sort', e.target.value)} options={SORTS} />
      </Field>
    </div>
  );
}

interface SlugChipsProps {
  type: SlugType;
  /** Web names separated by commas. */
  value: string;
  onChange: (value: string) => void;
  options: SlugOptions | null;
  disabled?: boolean;
}

function SlugChips({ type, value, onChange, options, disabled }: SlugChipsProps) {
  const [query, setQuery] = useState('');
  const chosen = value.split(',').filter(Boolean);
  const all: SlugOption[] = options?.of(type) ?? [];
  const words = query.trim().toLowerCase();
  return (
    <div>
      <Combobox
        query={query}
        onQuery={setQuery}
        loading={!options}
        disabled={disabled}
        placeholder={`Add ${SLUG_RULES[type].toLowerCase()}`}
        empty="Nothing found"
        items={all.filter((entry) => entry.name.toLowerCase().includes(words)).slice(0, 80).map((entry) => ({ key: entry.slug, content: entry.name, disabled: chosen.includes(entry.slug) }))}
        onPick={(slug) => {
          setQuery('');
          onChange([...chosen, slug].join(','));
        }}
      />
      {chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {chosen.map((slug) => (
            <Chip key={slug} text={all.find((entry) => entry.slug === slug)?.name ?? slug} disabled={disabled} onRemove={() => onChange(chosen.filter((other) => other !== slug).join(','))} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** Products that match right now, asked from the store itself. */
export function RulePreview({ rules, options }: { rules: Rules; options: SlugOptions | null }) {
  const [state, setState] = useState<{ total: number; products: ProductCard[] } | { message: string } | null>(null);
  const { flag, ...conditions } = Object.fromEntries(Object.entries(rules).filter(([, value]) => value !== '' && value !== null));
  // The store has no filter for the flags, but its flag collections do the same job.
  const flagCollection = flag ? options?.collections.find(({ mode, is_active, rules: own }) => mode === 'rule' && is_active && own?.flag === flag && Object.keys(own).every((key) => key === 'flag' || key === 'sort')) : undefined;
  const empty = !flag && !Object.keys(conditions).some((key) => key !== 'sort');
  const unknown = !!flag && !!options && !flagCollection;
  const query = JSON.stringify({ ...conditions, collection: flagCollection?.slug, per_page: 4 });
  const ready = !empty && !unknown && (!flag || !!flagCollection);

  useEffect(() => {
    if (!ready) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      api
        .getWithMeta<ProductCard[], PageMeta>('/products', { query: JSON.parse(query) as Rules, signal: abort.signal })
        .then(({ data, meta }) => setState({ total: meta.total, products: data }))
        .catch((error: unknown) => !abort.signal.aborted && setState({ message: errorMessage(error) }));
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [ready, query]);

  return (
    <div role="status" className="rounded-xl bg-brand-50/60 p-4">
      {empty ? (
        <p>Add a condition to see which products match.</p>
      ) : unknown ? (
        <p>The number of products appears in the list after saving.</p>
      ) : !state ? (
        <p className="flex items-center gap-2">
          <Spinner /> Counting products
        </p>
      ) : 'message' in state ? (
        <p>{state.message}</p>
      ) : (
        <>
          <p className="font-semibold text-ink-900">{state.total ? `${plural(state.total, 'product')} match now` : 'No product matches. Remove or change a condition.'}</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {state.products.map((product) => (
              <li key={product.id} className="min-w-0">
                <ProductLine name={product.name} image={product.image} price={product.price} />
              </li>
            ))}
          </ul>
          {state.total > state.products.length && <p className="mt-2 text-[13px] text-ink-500">and {number(state.total - state.products.length)} more. New products join by themselves.</p>}
        </>
      )}
    </div>
  );
}
