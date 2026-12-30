'use client';

import { ChevronDown, UserRound } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { Flyout } from '@/components/admin/design/controls/parts';
import { SearchList } from '@/components/admin/design/controls/search-list';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';

export interface Person {
  email: string;
  name: string | null;
}

interface PersonPickerProps {
  value: Person | null;
  onChange: (person: Person | null) => void;
  /** Words for "nobody chosen". */
  example?: string;
  label?: string;
}

const EXAMPLE = 'example';
const isAddress = (text: string) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(text);

/** Whose name, order or cart a preview shows. */
export function PersonPicker({ value, onChange, example = 'Example customer', label = 'Whose data is shown' }: PersonPickerProps) {
  return (
    <Flyout
      label={label}
      current={value ? (value.name ?? value.email) : example}
      panelClass="w-80"
      triggerClass="flex h-9 min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-ink-900 hover:bg-brand-50"
      trigger={
        <>
          <UserRound size={16} aria-hidden className="shrink-0 text-brand-600" />
          <span className="max-w-36 truncate">{value ? (value.name ?? value.email) : example}</span>
          <ChevronDown size={14} aria-hidden className="shrink-0 text-ink-500" />
        </>
      }
    >
      {(close) => (
        <People
          label={label}
          example={example}
          value={value}
          onPick={(person) => {
            onChange(person);
            close();
          }}
        />
      )}
    </Flyout>
  );
}

function People({ label, example, value, onPick }: { label: string; example: string; value: Person | null; onPick: (person: Person | null) => void }) {
  const { can } = useAdmin();
  const mayList = can('customers');
  const [query, setQuery] = useState('');
  const typed = useDeferredValue(query.trim());
  const { data, loading } = useAdminData<Person[]>(mayList ? '/customers' : null, { q: typed || undefined, per_page: 8 });
  const people = data ?? [];
  const line = (title: string, note: string) => (
    <span className="block">
      <span className="block truncate font-medium">{title}</span>
      <span className="block truncate text-xs text-ink-500">{note}</span>
    </span>
  );
  return (
    <SearchList
      label={label}
      query={query}
      onQuery={setQuery}
      placeholder={mayList ? 'Name or e-mail address' : 'E-mail address of a customer'}
      empty={loading ? 'Loading…' : 'Nobody found. You can type a full e-mail address.'}
      entries={[
        ...(typed ? [] : [{ key: EXAMPLE, chosen: !value, content: line(example, 'Invented data, always complete') }]),
        ...(isAddress(typed) && !people.some((person) => person.email === typed.toLowerCase()) ? [{ key: typed.toLowerCase(), content: line(typed, 'Use this address') }] : []),
        ...people.map((person) => ({ key: person.email, group: 'Customers', chosen: person.email === value?.email, content: line(person.name ?? person.email, person.email) })),
      ]}
      onPick={(key) => onPick(key === EXAMPLE ? null : (people.find((person) => person.email === key) ?? { email: key, name: null }))}
    />
  );
}
