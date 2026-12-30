'use client';

import type { VendorInput } from '@/types/api';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { api } from '@/lib/api-client';
import { INDIAN_STATES } from '@/lib/india';
import { normalizePhone } from '@/lib/phone';
import { isEmail, isPhone, isRequired, optionalGstin } from '@/lib/validation';
import { FormSuccess, HoneyPot } from './form-parts';
import { useForm } from './use-form';

export function VendorForm() {
  const form = useForm({
    initial: { company: '', contact_name: '', email: '', phone: '', gstin: '', address: '', city: '', state: '', supplies: '', message: '' },
    checks: {
      company: isRequired('your business name'),
      contact_name: isRequired('a contact name'),
      email: isEmail,
      phone: isPhone,
      gstin: optionalGstin,
      city: isRequired('your city'),
      state: (value) => (value ? null : 'Choose your state.'),
      supplies: isRequired('what you supply'),
    },
    send: ({ phone, gstin, address, message, ...values }, website) => {
      const input: VendorInput = { ...values, phone: normalizePhone(phone), gstin: gstin.replace(/\s/g, '').toUpperCase() || undefined, address: address.trim() || undefined, message: message.trim() || undefined };
      return api.post<{ message: string }>('/vendors/apply', { ...input, website });
    },
    lead: () => 'vendor',
  });
  const { errors, field } = form;

  if (form.result) {
    return (
      <FormSuccess title="Application received">
        <p>{form.result.message}</p>
        <Button href="/">Go to the homepage</Button>
      </FormSuccess>
    );
  }
  return (
    <form ref={form.ref} data-clarity-mask="true" method="post" onSubmit={form.onSubmit} noValidate className="relative rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-7">
      <h2 className="text-xl">Vendor application</h2>
      <p className="mt-1">Fields marked with * are needed. We use these details only to review your application.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Business name" error={errors.company} required>
          <Input {...field('company')} autoComplete="organization" maxLength={160} />
        </Field>
        <Field label="Contact person" error={errors.contact_name} required>
          <Input {...field('contact_name')} autoComplete="name" maxLength={120} />
        </Field>
        <Field label="E-mail" error={errors.email} required>
          <Input {...field('email')} type="email" autoComplete="email" />
        </Field>
        <Field label="Mobile number" error={errors.phone} required>
          <PhoneInput {...field('phone')} />
        </Field>
        <Field label="What do you supply?" error={errors.supplies} hint="For example: school books, notebooks, lab equipment, printing" required className="sm:col-span-2">
          <Input {...field('supplies')} maxLength={300} />
        </Field>
        <Field label="City" error={errors.city} required>
          <Input {...field('city')} autoComplete="address-level2" maxLength={80} />
        </Field>
        <Field label="State" error={errors.state} required>
          <Select {...field('state')} autoComplete="address-level1" options={INDIAN_STATES} placeholder="Choose a state" />
        </Field>
        <Field label="Address" error={errors.address}>
          <Input {...field('address')} autoComplete="street-address" maxLength={300} />
        </Field>
        <Field label="GSTIN" error={errors.gstin}>
          <Input {...field('gstin')} maxLength={15} className="uppercase" />
        </Field>
        <Field label="Anything else we should know?" error={errors.message} className="sm:col-span-2">
          <Textarea {...field('message')} maxLength={3000} />
        </Field>
      </div>
      <HoneyPot />
      {form.failure && (
        <Alert tone="error" className="mt-4">
          {form.failure}
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={!form.ready} loading={form.pending} className="mt-5 max-sm:w-full">
        Send application
      </Button>
    </form>
  );
}
