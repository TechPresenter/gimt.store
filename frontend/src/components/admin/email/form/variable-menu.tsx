'use client';

import { Braces } from 'lucide-react';
import { useState } from 'react';
import { Flyout } from '@/components/admin/design/controls/parts';
import { SearchList } from '@/components/admin/design/controls/search-list';
import { cn } from '@/lib/cn';
import { tokenOf } from '@/lib/admin/email/design';
import type { MailVariable, VariableGroup } from '@/types/email';
import { useMailForm } from './context';

const GROUPS: Record<VariableGroup, string> = {
  person: 'The person', order: 'The order', status: 'The order', shipment: 'The parcel', refund: 'The refund', quote_ref: 'The enquiry', quote: 'The quotation', action: 'This mail', staff: 'Your colleague', alert: 'The alert',
  cart: 'The cart', product: 'The product', coupon: 'The personal coupon', store: 'Your shop',
};

interface VariableMenuProps {
  /** Field the value goes into. */
  label: string;
  onPick: (token: string) => void;
  /** "Insert a value" as text instead of the small sign. */
  isWide?: boolean;
}

/** Values that are different in every mail, explained with an example. */
export function VariableMenu({ label, onPick, isWide }: VariableMenuProps) {
  const { variables, disabled } = useMailForm();
  if (!variables.length || disabled) return null;
  return (
    <Flyout
      label={`${label}: insert a value such as the name`}
      panelClass="w-80"
      triggerClass={cn('flex h-6 items-center justify-center gap-1 rounded-md text-xs font-semibold text-brand-700 hover:bg-brand-50', isWide ? 'px-1.5' : 'min-w-6')}
      trigger={
        <>
          <Braces size={14} aria-hidden /> {isWide && 'Insert value'}
        </>
      }
    >
      {(close) => (
        <VariableList
          variables={variables}
          onPick={(token) => {
            close();
            onPick(token);
          }}
        />
      )}
    </Flyout>
  );
}

function VariableList({ variables, onPick }: { variables: MailVariable[]; onPick: (token: string) => void }) {
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = variables.filter((variable) => !variable.is_link && words.every((word) => `${variable.label} ${variable.name}`.toLowerCase().includes(word)));
  return (
    <SearchList
      label="Values"
      query={query}
      onQuery={setQuery}
      placeholder="Search a value"
      empty="Nothing found."
      entries={found.map((variable) => ({
        key: variable.name,
        group: GROUPS[variable.group],
        content: (
          <span className="flex items-baseline justify-between gap-3">
            <span className="shrink-0 font-medium">{variable.label}</span>
            <span className="truncate text-xs text-ink-500">{variable.example}</span>
          </span>
        ),
      }))}
      onPick={(name) => onPick(tokenOf(name))}
    >
      <p className="mt-2 text-xs text-ink-500">Every reader sees their own value. What follows the line, as in {'{{first_name|there}}'}, is used when it is not known.</p>
    </SearchList>
  );
}
