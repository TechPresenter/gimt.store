'use client';

import { Send } from 'lucide-react';
import { useEffect } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import type { ContactInput } from '@/types/api';
import { api } from '@/lib/api-client';
import { normalizePhone } from '@/lib/phone';
import { isEmail, isRequired, optionalPhone } from '@/lib/validation';
import { FormSuccess, HoneyPot } from './form-parts';
import { useForm } from './use-form';

const ABOUT_PRODUCT = 'Product question';
const ABOUT_MAX = 200;
const SUBJECTS = ['Order or delivery', 'Return or refund', 'Payment', 'E-books and downloads', ABOUT_PRODUCT, 'Bulk or school order', 'Something else'];

export function ContactForm() {
  const form = useForm({
    initial: { name: '', email: '', phone: '', subject: '', order_number: '', message: '' },
    checks: {
      name: isRequired('your name'),
      email: isEmail,
      phone: optionalPhone,
      subject: (value) => (value ? null : 'Choose what your message is about.'),
      message: (value) => (value.trim().length >= 5 ? null : 'Write your message.'),
    },
    send: ({ phone, order_number, ...values }, website) => {
      const input: ContactInput = { ...values, phone: normalizePhone(phone) || undefined, order_number: order_number.trim() || undefined };
      return api.post<{ message: string }>('/contact', { ...input, website });
    },
    lead: () => 'contact',
  });
  const { errors, field, set } = form;

  // ?about=: a visitor asks for a product, because the shop is only a catalogue now.
  useEffect(() => {
    const about = new URLSearchParams(location.search).get('about')?.slice(0, ABOUT_MAX);
    if (!about) return;
    set('subject', ABOUT_PRODUCT);
    set('message', `I would like to know more about: ${about}\n`);
  }, []);

  if (form.result) {
    return (
      <FormSuccess title="Message sent">
        <p>{form.result.message}</p>
        <Button href="/shop">Continue shopping</Button>
      </FormSuccess>
    );
  }
  return (
    <form ref={form.ref} data-clarity-mask="true" method="post" onSubmit={form.onSubmit} noValidate className="relative rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-7">
      <h2 className="text-xl">Send us a message</h2>
      <p className="mt-1">We reply by e-mail. For an order, add its number so that we can find it at once.</p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Your name" error={errors.name} required>
          <Input {...field('name')} autoComplete="name" maxLength={120} />
        </Field>
        <Field label="E-mail" error={errors.email} required>
          <Input {...field('email')} type="email" autoComplete="email" />
        </Field>
        <Field label="Mobile number" error={errors.phone}>
          <PhoneInput {...field('phone')} />
        </Field>
        <Field label="Order number" error={errors.order_number}>
          <Input {...field('order_number')} maxLength={20} />
        </Field>
        <Field label="What is it about?" error={errors.subject} required className="sm:col-span-2">
          <Select {...field('subject')} options={SUBJECTS} placeholder="Choose a subject" />
        </Field>
        <Field label="Message" error={errors.message} required className="sm:col-span-2">
          <Textarea {...field('message')} rows={6} maxLength={5000} />
        </Field>
      </div>
      <HoneyPot />
      {form.failure && (
        <Alert tone="error" className="mt-4">
          {form.failure}
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={!form.ready} loading={form.pending} icon={<Send size={18} aria-hidden />} className="mt-5 max-sm:w-full">
        Send message
      </Button>
    </form>
  );
}
