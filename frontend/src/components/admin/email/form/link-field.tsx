'use client';

import { ChevronDown, ExternalLink, FileText, Link2, Mail, Package, Phone, TriangleAlert, WandSparkles, X, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { searchPlaces, useDirectory } from '@/components/admin/design/controls/directory';
import { describeLink, FIXED, KIND_NAMES, placeNote } from '@/components/admin/design/controls/links';
import { BOX, Flyout } from '@/components/admin/design/controls/parts';
import { SearchList, type ListEntry } from '@/components/admin/design/controls/search-list';
import { IconButton } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import type { MailVariable } from '@/types/email';
import { useMailForm } from './context';

const variableIn = (url: string, variables: MailVariable[]) => variables.find((variable) => url === `{{${variable.name}}}`);

/** What somebody typed as an address: a page of the shop, a website, an e-mail address or a phone number. */
function readAddress(text: string): string | null {
  const typed = text.trim();
  if (/^(https?:\/\/[^\s\\]+|\/(?![/\\])[^\s\\]*|mailto:[^\s@?]+@[^\s@?]+|tel:\+?[\d-]+)$/i.test(typed)) return typed;
  if (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(typed)) return `mailto:${typed}`;
  if (/^\+?[\d -]{8,16}$/.test(typed)) return `tel:${typed.replace(/[ -]/g, '')}`;
  return /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(typed) ? `https://${typed}` : null;
}

const Line = ({ icon: Glyph, title, note }: { icon: LucideIcon; title: string; note?: string }) => (
  <span className="flex min-w-0 items-center gap-2.5">
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-700"><Glyph size={15} /></span>
    <span className="min-w-0">
      <span className="line-clamp-2 leading-snug">{title}</span>
      {note && <span className="block truncate text-xs text-ink-500">{note}</span>}
    </span>
  </span>
);

interface MailLinkProps {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  nullable?: boolean;
}

/** Where a button or picture of a mail leads: a link that belongs to the reader (their order), a page of the shop, or any address. */
export function MailLink({ label, value, onChange, nullable }: MailLinkProps) {
  const { variables, disabled } = useMailForm();
  const directory = useDirectory();
  const own = value ? variableIn(value, variables) : undefined;
  const info = value && !own ? describeLink(value, directory, [], []) : null;
  const Glyph = own ? WandSparkles : info?.kind === 'unknown' ? TriangleAlert : value ? FileText : Link2;
  const title = own?.label ?? info?.title;
  return (
    <div>
      <span className="flex items-center gap-1">
        <Flyout
          label={label}
          current={title ?? 'no link'}
          disabled={disabled}
          panelClass="w-[22rem]"
          triggerClass={cn(BOX, 'flex min-h-9 min-w-0 flex-1 items-center gap-2 px-2.5 py-1 text-left')}
          trigger={
            <>
              <Glyph size={16} aria-hidden className={cn('shrink-0', info?.kind === 'unknown' ? 'text-amber-ink' : value ? 'text-brand-600' : 'text-ink-500')} />
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate', !value && 'text-ink-500')}>{title ?? 'Choose where it leads'}</span>
                {value && title !== value && <span className="block truncate text-xs text-ink-500">{own ? 'Different for every reader' : value}</span>}
              </span>
              <ChevronDown size={15} aria-hidden className="shrink-0 text-ink-500" />
            </>
          }
        >
          {(close) => (
            <LinkList
              label={label}
              value={value}
              onPick={(url) => {
                onChange(url);
                close();
              }}
            />
          )}
        </Flyout>
        {nullable && value && !disabled && <IconButton size="sm" label={`${label}: remove link`} icon={<X size={15} />} onClick={() => onChange(null)} />}
      </span>
      {info?.kind === 'unknown' && <p className="mt-1 text-xs text-amber-ink">No page of your shop has this address. Readers would see “page not found”.</p>}
    </div>
  );
}

function LinkList({ label, value, onPick }: { label: string; value: string | null; onPick: (url: string) => void }) {
  const { variables } = useMailForm();
  const { places, state } = useDirectory();
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLowerCase();
  const has = (...texts: string[]) => wanted.split(/\s+/).every((word) => texts.some((text) => text.toLowerCase().includes(word)));
  const entry = (key: string, group: string, icon: LucideIcon, title: string, note?: string): ListEntry => ({ key, group, chosen: key === value, content: <Line icon={icon} title={title} note={note} /> });

  const own = variables.filter((variable) => variable.is_link && has(variable.label, variable.name)).map((variable) => entry(`{{${variable.name}}}`, 'Different for every reader', WandSparkles, variable.label));
  const fixed = FIXED.filter(([path, name]) => has(path, name)).map(([path, name]) => entry(path, 'Pages of the shop', FileText, name, path));
  // Before anything is typed, the list stays short enough to read.
  const pool = wanted ? places : places.filter((place) => (place.kind === 'category' && !place.parent) || place.kind === 'collection' || place.kind === 'exam');
  const found = searchPlaces(pool, query, 60).map((place) => entry(place.path, KIND_NAMES[place.kind], place.kind === 'product' ? Package : FileText, place.name, placeNote(place)));
  const kinds = Object.values(KIND_NAMES);
  found.sort((a, b) => kinds.indexOf(a.group ?? '') - kinds.indexOf(b.group ?? ''));
  const typed = readAddress(query);
  const known = [...own, ...fixed, ...found];
  const address = typed && !known.some((item) => item.key === typed) ? [entry(typed, 'This address', typed.startsWith('mailto') ? Mail : typed.startsWith('tel') ? Phone : ExternalLink, typed)] : [];

  return (
    <SearchList
      label={label}
      query={query}
      onQuery={setQuery}
      entries={[...address, ...known]}
      onPick={onPick}
      placeholder="Search, or paste an address"
      listClass="max-h-80"
      empty={state === 'loading' ? 'Loading…' : 'Nothing found. Type an address such as /offers or https://example.com'}
    />
  );
}
