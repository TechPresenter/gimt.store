'use client';

import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { Address, AddressInput } from '@/types/api';
import { useAuth } from '@/components/providers/auth';
import { useToast } from '@/components/providers/toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ConfirmDialog, Modal } from '@/components/ui/overlay';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api-client';
import { useApi, useSubmit } from '@/lib/use-api';
import { AccountHeading } from './account-shell';
import { AddressForm, AddressText } from './address-form';
import { LoadError } from './load-error';

export function AddressesView() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, reload } = useApi<Address[]>('/account/addresses');
  const [editing, setEditing] = useState<Address | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Address | null>(null);

  const change = useSubmit(async (request: () => Promise<unknown>, message: string) => {
    try {
      await request();
      toast.success(message);
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
    setDeleting(null);
    reload();
  });
  const makeDefault = ({ id, ...rest }: Address) => {
    const input: AddressInput = { ...rest, is_default: true };
    void change.run(() => api.put(`/account/addresses/${id}`, input), 'Default address changed');
  };
  const addButton = (
    <Button icon={<Plus size={17} aria-hidden />} onClick={() => setEditing('new')}>
      Add address
    </Button>
  );

  return (
    <>
      <AccountHeading title="Addresses" text="Saved addresses make checkout faster." action={data?.length ? addButton : undefined} />
      {error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : !data ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 rounded-card" />
          <Skeleton className="h-44 rounded-card" />
        </div>
      ) : !data.length ? (
        <Card>
          <EmptyState icon={<MapPin />} title="No address saved yet" text="Add your home, hostel or school address." action={addButton} />
        </Card>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {data.map((address) => (
            <li key={address.id}>
              <Card className="flex h-full flex-col">
                <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-900">
                  {address.name}
                  <Badge tone="gray">{address.label}</Badge>
                  {address.is_default && <Badge tone="mint">Default</Badge>}
                </p>
                <AddressText address={address} className="mt-1.5" />
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <Button size="sm" variant="outline" icon={<Pencil size={15} aria-hidden />} onClick={() => setEditing(address)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="outline" icon={<Trash2 size={15} aria-hidden />} onClick={() => setDeleting(address)}>
                    Delete
                  </Button>
                  {!address.is_default && (
                    <Button size="sm" variant="ghost" disabled={change.pending} onClick={() => makeDefault(address)}>
                      Make default
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add an address' : 'Edit address'}>
        {editing && user && (
          <AddressForm
            address={editing === 'new' ? undefined : editing}
            user={user}
            onCancel={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              toast.success('Address saved');
              reload();
            }}
          />
        )}
      </Modal>
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && void change.run(() => api.delete(`/account/addresses/${deleting.id}`), 'Address deleted')}
        title="Delete this address?"
        confirmLabel="Delete address"
        danger
        pending={change.pending}
      >
        <p>Orders you have already placed keep their delivery address.</p>
      </ConfirmDialog>
    </>
  );
}
