'use client';

import { Plus, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import { Grip } from '@/components/admin/design/controls/item-list';
import { BOX, Flyout, SelectBox } from '@/components/admin/design/controls/parts';
import { SearchList } from '@/components/admin/design/controls/search-list';
import { moved, useSortable } from '@/components/admin/design/controls/sortable';
import { Chip, EntityMultiPicker, EntityPicker, ProductSearch } from '@/components/admin/kit/entity-picker';
import { IconButton } from '@/components/ui/button';
import { useFieldProps } from '@/components/ui/field';
import { MediaImage } from '@/components/ui/media-image';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { cn } from '@/lib/cn';
import { inr, plural } from '@/lib/format';
import { INDIAN_STATES } from '@/lib/india';
import { useApi } from '@/lib/use-api';
import type { Collection, ProductCard, TermType } from '@/types/api';
import type { WhatsAppTemplate } from '@/types/admin';
import type { MailTag } from '@/types/email';
import { useMailForm } from './context';

// ── Several texts from a list ───────────────────────────────
interface ManyProps {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  options: { value: string; note?: string }[];
  /** "Add a state" */
  addLabel: string;
  /** Texts that are not on the list may be typed. */
  canCreate?: boolean;
  max?: number;
}

function ManyOf({ label, value, onChange, options, addLabel, canCreate, max = Infinity }: ManyProps) {
  const { disabled } = useMailForm();
  const [query, setQuery] = useState('');
  const typed = query.trim();
  const free = options.filter((option) => !value.includes(option.value) && option.value.toLowerCase().includes(typed.toLowerCase()));
  const isNew = canCreate && typed !== '' && ![...value, ...options.map((option) => option.value)].some((known) => known.toLowerCase() === typed.toLowerCase());
  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {value.map((text) => (
            <Chip key={text} text={text} disabled={disabled} onRemove={() => onChange(value.filter((other) => other !== text))} />
          ))}
        </ul>
      )}
      {!disabled && value.length < max && (
        <Flyout label={`${label}: ${addLabel}`} panelClass="w-72" triggerClass={cn(BOX, 'flex h-9 w-full items-center gap-2 px-2.5 text-ink-500')} trigger={<><Plus size={15} aria-hidden /> {addLabel}</>}>
          {(close) => (
            <SearchList
              label={label}
              query={query}
              onQuery={setQuery}
              placeholder={canCreate ? 'Search or type a new one' : 'Search'}
              empty={canCreate ? 'None yet. Type a name and press Enter.' : 'Nothing found.'}
              entries={[
                ...(isNew ? [{ key: typed, content: <>Use “{typed}”</> }] : []),
                ...free.map((option) => ({ key: option.value, content: <span className="flex justify-between gap-3">{option.value}{option.note && <span className="text-xs text-ink-500">{option.note}</span>}</span> })),
              ]}
              onPick={(key) => {
                onChange([...value, key]);
                setQuery('');
                close();
              }}
            />
          )}
        </Flyout>
      )}
      {disabled && !value.length && <p className="text-[13px] text-ink-500">None</p>}
    </div>
  );
}

type ValueProps<V> = { label: string; value: V; onChange: (value: V) => void; max?: number };

const STATES = INDIAN_STATES.map((state) => ({ value: state }));
export const StatesPicker = (props: ValueProps<string[]>) => <ManyOf {...props} options={STATES} addLabel="Add a state" />;

export function TagsPicker({ single, ...props }: ValueProps<string[]> & { single?: boolean }) {
  const tags = useAdminData<MailTag[]>('/email/tags').data ?? [];
  return <ManyOf {...props} max={single ? 1 : props.max} canCreate options={tags.map(({ tag, people }) => ({ value: tag, note: plural(people, 'person', 'people') }))} addLabel={single ? 'Choose or type a tag' : 'Add a tag'} />;
}

// ── Parts of the shop ───────────────────────────────────────
const TERM_TYPES: Record<TermType, string> = { exam: 'Exams', class: 'Classes', course: 'Courses', subject: 'Subjects', board: 'Boards', language: 'Languages' };

export const CategoryPicker = ({ label, value, onChange }: ValueProps<number | null>) => <EntityPicker type="category" label={label} value={value} onChange={onChange} disabled={useMailForm().disabled} placeholder="Search a category" />;
export const CategoriesPicker = ({ label, value, onChange }: ValueProps<number[]>) => <EntityMultiPicker type="category" label={label} value={value} onChange={onChange} disabled={useMailForm().disabled} placeholder="Add a category" />;

/** Terms of all kinds in one list: owners think "NEET", not "exam". */
function useTerms() {
  const { entities } = useAdminOptions();
  return (Object.keys(TERM_TYPES) as TermType[]).flatMap((type) => entities(type).map((term) => ({ ...term, kind: TERM_TYPES[type] })));
}

function TermList({ label, chosen, onPick }: { label: string; chosen: number[]; onPick: (id: number) => void }) {
  const terms = useTerms();
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = terms.filter((term) => !chosen.includes(term.id) && words.every((word) => `${term.name} ${term.kind}`.toLowerCase().includes(word)));
  return <SearchList label={label} query={query} onQuery={setQuery} placeholder="Search an exam, class or subject" empty="Nothing found." entries={found.map((term) => ({ key: String(term.id), group: term.kind, content: term.name }))} onPick={(id) => onPick(Number(id))} />;
}

export function TermPicker({ label, value, onChange }: ValueProps<number | null>) {
  const { disabled } = useMailForm();
  const chosen = useTerms().find((term) => term.id === value);
  return (
    <Flyout label={label} current={chosen?.name} disabled={disabled} panelClass="w-72" triggerClass={cn(BOX, 'flex h-9 w-full items-center px-2.5 text-left', !chosen && 'text-ink-500')} trigger={<span className="truncate">{chosen ? `${chosen.name} (${chosen.kind})` : 'Choose…'}</span>}>
      {(close) => (
        <TermList
          label={label}
          chosen={[]}
          onPick={(id) => {
            onChange(id);
            close();
          }}
        />
      )}
    </Flyout>
  );
}

export function TermsPicker({ label, value, onChange }: ValueProps<number[]>) {
  const { disabled } = useMailForm();
  const terms = useTerms();
  return (
    <div>
      {value.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {value.map((id) => (
            <Chip key={id} text={terms.find((term) => term.id === id)?.name ?? `No. ${id}`} disabled={disabled} onRemove={() => onChange(value.filter((other) => other !== id))} />
          ))}
        </ul>
      )}
      {!disabled && (
        <Flyout label={`${label}: add`} panelClass="w-72" triggerClass={cn(BOX, 'flex h-9 w-full items-center gap-2 px-2.5 text-ink-500')} trigger={<><Plus size={15} aria-hidden /> Add an exam, class or subject</>}>
          {(close) => (
            <TermList
              label={label}
              chosen={value}
              onPick={(id) => {
                onChange([...value, id]);
                close();
              }}
            />
          )}
        </Flyout>
      )}
    </div>
  );
}

export function CollectionPicker({ label, value, onChange }: ValueProps<number | null>) {
  const { disabled } = useMailForm();
  const { data, error } = useApi<Collection[]>('/collections');
  return (
    <SelectBox aria-label={label} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(Number(e.target.value) || null)}>
      <option value="">{error ? 'The collections could not be loaded' : data ? 'Choose…' : 'Loading…'}</option>
      {data?.map((collection) => (
        <option key={collection.id} value={collection.id}>
          {collection.name} ({plural(collection.product_count, 'product')})
        </option>
      ))}
    </SelectBox>
  );
}

/** Products in the order in which the mail shows them. */
export function ProductsPicker({ label, value, onChange, max = 12 }: ValueProps<number[]>) {
  const { disabled } = useMailForm();
  // The public endpoint takes 24 ids at most.
  const known = useApi<ProductCard[]>(value.length ? `/products/by-ids?ids=${value.slice(0, 24).join(',')}` : null);
  const products = new Map(known.data?.map((product) => [product.id, product]));
  const nameOf = (index: number) => products.get(value[index] ?? 0)?.name ?? `Product ${index + 1}`;
  const sort = useSortable({ count: value.length, nameOf, onMove: (from, to) => onChange(moved(value, from, to)) });
  return (
    <div className="grid grid-cols-1 gap-2">
      {value.length > 0 && (
        <ul ref={sort.list} aria-label={label} className="grid grid-cols-1 gap-1">
          {value.map((id, index) => {
            const product = products.get(id);
            return (
              <li key={id} style={sort.styleOf(index)} className={cn('flex min-w-0 items-center gap-2 rounded-lg border border-line bg-surface py-1 pr-1', sort.isDragged(index) && 'shadow-lift')}>
                {disabled ? <span className="w-1" /> : <Grip {...sort.grip(index)} />}
                {product ? (
                  <>
                    <MediaImage src={product.image} alt="" width={32} height={32} className="size-8 shrink-0 rounded-md border border-line bg-surface object-contain" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-ink-900">{product.name}</span>
                      <span className="block text-xs text-ink-500">
                        {inr(product.price)}
                        {!product.in_stock && ' · Out of stock'}
                      </span>
                    </span>
                  </>
                ) : known.loading ? (
                  <Skeleton className="h-8 flex-1 rounded-md" />
                ) : (
                  <span className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-[13px] text-amber-ink">
                    <TriangleAlert size={15} aria-hidden className="shrink-0" /> No longer in the shop
                  </span>
                )}
                {!disabled && <IconButton size="sm" label={`Remove ${nameOf(index)}`} icon={<X size={15} />} onClick={() => onChange(value.filter((other) => other !== id))} />}
              </li>
            );
          })}
        </ul>
      )}
      <p role="status" className="sr-only">{sort.status}</p>
      {!disabled && value.length < max && <ProductSearch label={`${label}: add a product`} placeholder="Add: name, SKU or ISBN" exclude={value} onPick={(product) => onChange([...value, product.id])} />}
      {value.length >= max && <p className="text-xs text-ink-500">{max} products are the most that fit here.</p>}
    </div>
  );
}

// ── Time ────────────────────────────────────────────────────
export function TimePicker({ label, value, onChange }: ValueProps<string>) {
  const { disabled } = useMailForm();
  return <input {...useFieldProps({})} type="time" aria-label={label} value={value} disabled={disabled} onChange={(e) => e.target.value && onChange(e.target.value)} className={cn(BOX, 'h-9 w-full px-2.5')} />;
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export function WeekdaysPicker({ label, value, onChange }: ValueProps<number[]>) {
  const { disabled } = useMailForm();
  return (
    <div role="group" aria-label={label} className="flex gap-1">
      {WEEKDAYS.map((name, i) => {
        const on = value.includes(i + 1);
        return (
          <button key={name} type="button" aria-pressed={on} disabled={disabled} onClick={() => onChange((on ? value.filter((day) => day !== i + 1) : [...value, i + 1]).sort())} className={cn('h-8 flex-1 rounded-md text-xs font-semibold transition-colors disabled:cursor-not-allowed', on ? 'bg-brand-600 text-on-brand' : 'bg-brand-50 text-ink-600 enabled:hover:bg-brand-100')}>
            {name}
          </button>
        );
      })}
    </div>
  );
}

// ── WhatsApp ────────────────────────────────────────────────
export function useWhatsAppTemplates() {
  const { data, error, loading } = useAdminData<WhatsAppTemplate[]>('/whatsapp/templates');
  return { templates: data?.filter((template) => !template.status || template.status.toLowerCase() === 'approved') ?? [], error, loading };
}

/** Name and language belong together: one name can be approved in several languages. */
export function WhatsAppTemplatePicker({ label, value, language, onChange }: { label: string; value: string; language: string; onChange: (template: string, language: string) => void }) {
  const { disabled } = useMailForm();
  const { templates, error, loading } = useWhatsAppTemplates();
  const keyOf = (template: { name: string; language: string }) => `${template.name} ${template.language}`;
  const current = value ? keyOf({ name: value, language }) : '';
  const chosen = templates.find((template) => keyOf(template) === current);
  return (
    <div>
      <SelectBox
        aria-label={label}
        value={current}
        disabled={disabled}
        onChange={(e) => {
          const next = templates.find((template) => keyOf(template) === e.target.value);
          onChange(next?.name ?? '', next?.language ?? language);
        }}
      >
        <option value="">{loading && !templates.length ? 'Loading…' : 'Choose a template'}</option>
        {value && !chosen && <option value={current}>{value} ({language})</option>}
        {templates.map((template) => (
          <option key={keyOf(template)} value={keyOf(template)}>
            {template.name} ({template.language})
          </option>
        ))}
      </SelectBox>
      {error && <p className="mt-1.5 rounded-lg bg-amber-soft px-3 py-2 text-[13px] text-amber-ink">{error.status === 409 ? 'WhatsApp is not connected yet. Connect Snapkio under Settings, WhatsApp first.' : error.message}</p>}
      {chosen?.body && <p className="mt-1.5 rounded-lg bg-mint-soft px-3 py-2 text-[13px] whitespace-pre-line text-ink-900">{chosen.body}</p>}
    </div>
  );
}
