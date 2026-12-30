'use client';

import { useRef, useState, type FormEvent } from 'react';
import type { Address, AddressInput, PincodeCheck, User } from '@/types/api';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input, Select } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { INDIAN_STATES } from '@/lib/india';
import { normalizePhone, readablePhone } from '@/lib/phone';
import { useApi, useSubmit } from '@/lib/use-api';
import { useFocusInvalid } from '@/lib/use-fields';
import { isPhone, isPincode, isRequired, validate } from '@/lib/validation';

const LABELS = ['Home', 'Hostel', 'Office', 'School'];

interface AddressFormProps {
  /** The address to change; without it a new one is added. */
  address?: Address;
  user: User;
  onSaved: (address: Address) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

export function AddressForm({ address, user, onSaved, onCancel, submitLabel = 'Save address' }: AddressFormProps) {
  const [values, setValues] = useState({
    name: address?.name ?? user.name,
    phone: address?.phone ?? user.phone ?? '',
    pincode: address?.pincode ?? '',
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    landmark: address?.landmark ?? '',
    city: address?.city ?? '',
    state: address?.state ?? '',
    label: address?.label ?? 'Home',
  });
  const [isDefault, setIsDefault] = useState(address?.is_default ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const pincode = values.pincode.replace(/\s/g, '');
  const { data: check } = useApi<PincodeCheck>(isPincode(pincode) ? null : '/shipping/check', { pincode });
  const delivery = check?.pincode === pincode ? check : null;
  const save = useSubmit(
    (input: AddressInput) => (address ? api.put<Address>(`/account/addresses/${address.id}`, input) : api.post<Address>('/account/addresses', input)),
    onSaved,
  );
  const form = useRef<HTMLFormElement>(null);
  useFocusInvalid(form, errors, save.error);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    // Inside checkout this form sits next to others: keep the event to itself.
    e.stopPropagation();
    const found = validate({ ...values, pincode }, {
      name: isRequired('the receiver’s name'),
      phone: isPhone,
      pincode: isPincode,
      line1: isRequired('the house number and street'),
      city: isRequired('the city'),
      state: (state) => (state ? null : 'Choose a state.'),
    });
    setErrors(found);
    if (Object.keys(found).length) return;
    const text = (value: string) => value.trim() || null;
    void save.run({
      ...values,
      pincode,
      phone: normalizePhone(values.phone),
      line2: text(values.line2),
      landmark: text(values.landmark),
      label: text(values.label) ?? 'Home',
      is_default: isDefault,
    });
  }

  const bind = (name: keyof typeof values) => ({
    name,
    value: values[name],
    onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })),
  });
  const fieldErrors = { ...save.fields, ...errors };

  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="space-y-4">
      {save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Receiver’s name" error={fieldErrors.name} required>
          <Input {...bind('name')} autoComplete="shipping name" maxLength={120} data-autofocus />
        </Field>
        <Field label="Mobile number" error={fieldErrors.phone} required>
          <PhoneInput {...bind('phone')} autoComplete="shipping tel" />
        </Field>
        <Field
          label="PIN code"
          error={fieldErrors.pincode}
          required
          className="sm:col-span-2"
          hint={delivery && <span className={cn('font-medium', delivery.serviceable ? 'text-mint-ink' : 'text-rose-ink')}>{delivery.message}</span>}
        >
          <Input {...bind('pincode')} inputMode="numeric" autoComplete="shipping postal-code" maxLength={7} className="sm:max-w-44" />
        </Field>
        <Field label="House no., building, street" error={fieldErrors.line1} required className="sm:col-span-2">
          <Input {...bind('line1')} autoComplete="shipping address-line1" maxLength={200} />
        </Field>
        <Field label="Area, colony (optional)" error={fieldErrors.line2}>
          <Input {...bind('line2')} autoComplete="shipping address-line2" maxLength={200} />
        </Field>
        <Field label="Landmark (optional)" error={fieldErrors.landmark}>
          <Input {...bind('landmark')} autoComplete="off" maxLength={120} placeholder="E.g. near the post office" />
        </Field>
        <Field label="City or town" error={fieldErrors.city} required>
          <Input {...bind('city')} autoComplete="shipping address-level2" maxLength={80} />
        </Field>
        <Field label="State" error={fieldErrors.state} required>
          <Select {...bind('state')} options={INDIAN_STATES} placeholder="Choose a state" autoComplete="shipping address-level1" />
        </Field>
      </div>
      <Field label="Save as" error={fieldErrors.label}>
        <Input {...bind('label')} list="address-labels" autoComplete="off" maxLength={30} className="sm:max-w-44" />
      </Field>
      <datalist id="address-labels">
        {LABELS.map((label) => (
          <option key={label} value={label} />
        ))}
      </datalist>
      {!address?.is_default && <Checkbox label="Use as my default address" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={save.pending}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="outline" onClick={onCancel} disabled={save.pending}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** Name, street and city on a few lines. */
export function AddressText({ address, className }: { address: Pick<Address, 'line1' | 'line2' | 'landmark' | 'city' | 'state' | 'pincode' | 'phone'>; className?: string }) {
  return (
    <span className={cn('block', className)}>
      {[address.line1, address.line2, address.landmark].filter(Boolean).join(', ')}
      <br />
      {address.city}, {address.state} {address.pincode}
      <br />
      Phone: {readablePhone(address.phone)}
    </span>
  );
}
