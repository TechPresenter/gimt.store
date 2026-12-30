'use client';

import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import type { Address, User } from '@/types/api';
import { AddressForm, AddressText } from '@/components/account/address-form';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, IconButton } from '@/components/ui/button';
import { RadioCards } from '@/components/ui/choice';
import { Skeleton } from '@/components/ui/skeleton';

interface AddressStepProps {
  user: User;
  addresses: Address[] | null;
  /** Loading the addresses failed. */
  onRetry?: () => void;
  selected: Address | null;
  /** Why we cannot deliver to the selected address. */
  problem: string | null;
  onSelect: (id: number) => void;
  /** After an address was added or changed. */
  onSaved: (address: Address) => void;
}

export function AddressStep({ user, addresses, onRetry, selected, problem, onSelect, onSaved }: AddressStepProps) {
  const [editing, setEditing] = useState<Address | 'new' | null>(null);

  if (!addresses) {
    return onRetry ? (
      <Alert
        tone="error"
        action={
          <Button size="sm" variant="outline" onClick={onRetry}>
            Try again
          </Button>
        }
      >
        We could not load your addresses.
      </Alert>
    ) : (
      <Skeleton className="h-24 rounded-xl" />
    );
  }

  const saved = (address: Address) => {
    setEditing(null);
    onSaved(address);
  };
  if (editing || !addresses.length) {
    const address = editing && editing !== 'new' ? editing : undefined;
    return <AddressForm key={address?.id ?? 'new'} address={address} user={user} onSaved={saved} onCancel={addresses.length ? () => setEditing(null) : undefined} submitLabel="Deliver here" />;
  }
  return (
    <div className="space-y-3">
      <RadioCards
        legend="Deliver to"
        hideLegend
        className="xl:grid-cols-2"
        value={selected ? String(selected.id) : null}
        onChange={(id) => onSelect(Number(id))}
        options={addresses.map((a) => ({
          value: String(a.id),
          title: (
            <span className="flex flex-wrap items-center gap-2">
              {a.name}
              <Badge tone="gray">{a.label}</Badge>
            </span>
          ),
          description: <AddressText address={a} />,
          aside: <IconButton size="sm" label={`Edit the address of ${a.name}, ${a.label}`} icon={<Pencil size={16} />} onClick={() => setEditing(a)} />,
        }))}
      />
      {problem && (
        <Alert tone="error" title="We cannot deliver here">
          {problem} Choose another address, or remove the items that need delivery.
        </Alert>
      )}
      <Button variant="ghost" icon={<Plus size={17} aria-hidden />} onClick={() => setEditing('new')}>
        Add a new address
      </Button>
    </div>
  );
}
