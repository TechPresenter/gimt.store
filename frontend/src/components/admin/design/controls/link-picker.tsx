'use client';

import { BookUser, ChevronDown, ExternalLink, FileText, GraduationCap, House, LayoutGrid, LibraryBig, Link2, Mail, MessageCircle, Newspaper, Package, PanelsTopLeft, Phone, Sparkles, Store, Target, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui/button';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { useControls } from './context';
import { searchPlaces, useDirectory, type Place, type PlaceKind } from './directory';
import { ACTIONS, describeLink, FIXED, KIND_NAMES, placeNote, readLink, type LinkInfo } from './links';
import { BOX, Flyout, Segmented } from './parts';
import { SearchList, type ListEntry } from './search-list';

export interface LinkPickerProps {
  value: string | null;
  onChange(value: string | null): void;
  label: string;
  nullable?: boolean;
  disabled?: boolean;
}

const ICONS: Record<LinkInfo['kind'], LucideIcon> = {
  fixed: House, landing: PanelsTopLeft, page: FileText, category: LayoutGrid, collection: LibraryBig, exam: Target, class: GraduationCap, course: GraduationCap, brand: Store, author: BookUser, post: Newspaper, product: Package,
  action: MessageCircle, popup: Sparkles, web: ExternalLink, mail: Mail, phone: Phone, unknown: TriangleAlert,
};

const FILTERS = { all: 'All', category: 'Categories', collection: 'Collections', exam: 'Exams', product: 'Products' } as const;
type Filter = keyof typeof FILTERS;

/** Where a button or picture leads: chosen by name from the pages, categories and products of the shop, or any address. */
export function LinkPicker({ value, onChange, label, nullable, disabled }: LinkPickerProps) {
  const { pages = [], popups = [], ...controls } = useControls();
  const directory = useDirectory();
  const off = disabled ?? controls.disabled;
  const info = value ? describeLink(value, directory, pages, popups) : null;
  const Glyph = info ? ICONS[info.kind] : Link2;
  return (
    <div>
      <span className="flex items-center gap-1">
        <Flyout
          label={label}
          current={info ? info.title : 'no link'}
          disabled={off}
          panelClass="w-[22rem]"
          triggerClass={cn(BOX, 'flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2.5 py-1 text-left')}
          trigger={
            <>
              <Glyph size={16} aria-hidden className={cn('shrink-0', info?.kind === 'unknown' ? 'text-amber-ink' : info ? 'text-brand-600' : 'text-ink-500')} />
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate', !info && 'text-ink-500')}>{info ? info.title : 'Choose where it leads'}</span>
                {value && info && info.title !== value && info.kind !== 'action' && <span className="block truncate text-xs text-ink-500">{value}</span>}
              </span>
              <ChevronDown size={15} aria-hidden className="shrink-0 text-ink-500" />
            </>
          }
        >
          {(close) => (
            <Panel
              label={label}
              value={value}
              onPick={(url) => {
                onChange(url);
                close();
              }}
            />
          )}
        </Flyout>
        {nullable && value && !off && <IconButton size="sm" label={`${label}: remove link`} icon={<X size={15} />} onClick={() => onChange(null)} />}
      </span>
      {info?.kind === 'unknown' && <p className="mt-1 text-xs text-amber-ink">No page of your shop has this address. Visitors would see “page not found”.</p>}
    </div>
  );
}

const Line = ({ icon: Glyph, image, title, note }: { icon: LucideIcon; image?: string | null; title: string; note?: string }) => (
  <span className="flex min-w-0 items-center gap-2.5">
    {image ? <MediaImage src={image} alt="" width={28} height={28} className="size-7 shrink-0 rounded-md border border-line bg-white object-contain" /> : <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-700"><Glyph size={15} /></span>}
    <span className="min-w-0">
      <span className="line-clamp-2 leading-snug">{title}</span>
      {note && <span className="block truncate text-xs text-ink-500">{note}</span>}
    </span>
  </span>
);

function Panel({ label, value, onPick }: { label: string; value: string | null; onPick: (url: string) => void }) {
  const { pages = [], popups = [] } = useControls();
  const { places, state } = useDirectory();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const wanted = query.trim().toLowerCase();
  const has = (...texts: string[]) => wanted.split(/\s+/).every((word) => texts.some((text) => text.toLowerCase().includes(word)));
  const entry = (url: string, group: string, content: ListEntry['content']): ListEntry => ({ key: url, group, content, chosen: url === value });

  const own = filter !== 'all' ? [] : [
    ...pages.filter((page) => has(page.title, page.slug)).map((page) => entry(`/p/${page.slug}`, 'Your own pages', <Line icon={PanelsTopLeft} title={page.title} note={`/p/${page.slug}`} />)),
    ...popups.filter((popup) => has(popup.name, 'popup')).map((popup) => entry(popup.selector, 'Popups', <Line icon={Sparkles} title={popup.name} note="Opens this popup" />)),
    ...FIXED.filter(([path, name]) => has(path, name)).map(([path, name]) => entry(path, 'Pages of the shop', <Line icon={path === '/' ? House : FileText} title={name} note={path} />)),
    ...ACTIONS.filter(([, name, note]) => has(name, note)).map(([url, name, note]) => entry(url, 'Contact', <Line icon={url.startsWith('tel') ? Phone : url.startsWith('mail') ? Mail : MessageCircle} title={name} note={note} />)),
  ];
  // Before anything is typed, the list stays short enough to read.
  const pool = filter === 'all' ? places.filter((place) => wanted || (place.kind === 'category' && !place.parent) || place.kind === 'collection') : places.filter((place) => place.kind === filter);
  const order = Object.keys(KIND_NAMES) as PlaceKind[];
  const found = searchPlaces(pool, query, 80).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const typed = filter === 'all' ? readLink(query) : null;
  const entries: ListEntry[] = [
    ...(typed && !own.some((item) => item.key === typed) && !found.some((place) => place.path === typed) ? [{ key: typed, group: 'This address', content: <Line icon={ExternalLink} title={typed} /> }] : []),
    ...own,
    ...found.map((place) => entry(place.path, KIND_NAMES[place.kind], <Line icon={ICONS[place.kind]} image={place.image} title={place.name} note={placeNote(place)} />)),
  ];

  return (
    <SearchList
      label={label}
      query={query}
      onQuery={setQuery}
      entries={entries}
      onPick={onPick}
      placeholder="Search, or paste an address"
      listClass="max-h-80"
      empty={state === 'loading' ? 'Loading…' : state === 'failed' ? 'Your pages could not be loaded. You can still type an address such as /offers.' : 'Nothing found. Type an address such as /offers or https://example.com'}
    >
      <Segmented label="Show" value={filter} onChange={setFilter} options={(Object.keys(FILTERS) as Filter[]).map((key) => ({ value: key, label: FILTERS[key] }))} className="mt-2" />
    </SearchList>
  );
}

interface PlacePickerProps {
  kind: PlaceKind;
  value: string | null;
  onChange: (place: Place) => void;
  label: string;
  disabled?: boolean;
}

/** One category, collection, exam, class or brand by its web name. */
export function PlacePicker({ kind, value, onChange, label, disabled }: PlacePickerProps) {
  const controls = useControls();
  const { places, state } = useDirectory();
  const [query, setQuery] = useState('');
  const options = places.filter((place) => place.kind === kind);
  const chosen = options.find((place) => place.slug === value);
  const lost = !!value && !chosen && state === 'ready';
  return (
    <div>
      <Flyout
        label={label}
        current={chosen?.name ?? value ?? 'nothing chosen'}
        disabled={disabled ?? controls.disabled}
        panelClass="w-[19rem]"
        triggerClass={cn(BOX, 'flex min-h-9 w-full items-center gap-2 px-2.5 py-1 text-left')}
        trigger={
          <>
            <span className={cn('min-w-0 flex-1 truncate', !value && 'text-ink-500')}>{chosen ? (chosen.parent ? `${chosen.parent} › ${chosen.name}` : chosen.name) : value || 'Choose…'}</span>
            <ChevronDown size={15} aria-hidden className="shrink-0 text-ink-500" />
          </>
        }
      >
        {(close) => (
          <SearchList
            label={label}
            query={query}
            onQuery={setQuery}
            placeholder={`Search ${KIND_NAMES[kind].toLowerCase()}`}
            empty={state === 'loading' ? 'Loading…' : 'Nothing found.'}
            entries={searchPlaces(options, query, 100).map((place) => ({ key: place.path, chosen: place.slug === value, content: <Line icon={ICONS[kind]} image={place.image} title={place.name} note={place.parent} /> }))}
            onPick={(path) => {
              const place = options.find((option) => option.path === path);
              if (place) onChange(place);
              setQuery('');
              close();
            }}
          />
        )}
      </Flyout>
      {lost && <p className="mt-1 text-xs text-amber-ink">This one is no longer in your shop. Choose another.</p>}
    </div>
  );
}
