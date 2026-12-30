'use client';

import { Mail, MessageCircle, Phone } from 'lucide-react';
import Link from 'next/link';
import { useId, type ReactNode } from 'react';
import { Form } from '@/components/admin/kit/form';
import { Avatar } from '@/components/admin/kit/avatar';
import { Button, buttonClass } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import type { AdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import { toE164 } from '@/lib/phone';
import { phoneHref, whatsappHref } from '@/lib/urls';

/** Without an id the order page looks the number up. */
export const orderHref = (order: { order_number: string; order_id?: number }) => `/admin/orders/${order.order_id ?? order.order_number}`;

export const linkClass = 'font-semibold text-accent-ink hover:underline';

export const OrderLink = ({ number, id, className }: { number: string; id?: number; className?: string }) => (
  <Link href={orderHref({ order_number: number, order_id: id })} className={cn(linkClass, 'whitespace-nowrap', className)}>
    #{number}
  </Link>
);

/** Picture or initials with a name and a second line. */
export function Person({ name, note, avatar, href, size = 34 }: { name: string; note?: ReactNode; avatar?: string | null; href?: string | false; size?: number }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar name={name} src={avatar} size={size} />
      <span className="min-w-0">
        {href ? (
          <Link href={href} className="block font-semibold text-ink-900 hover:text-brand-700 hover:underline">
            {name}
          </Link>
        ) : (
          <span className="block font-medium text-ink-900">{name}</span>
        )}
        {note && <span className="block text-xs break-all text-ink-500">{note}</span>}
      </span>
    </span>
  );
}

/** Two lines in one table cell. */
export const Stacked = ({ children, note }: { children: ReactNode; note?: ReactNode }) => (
  <span className="block">
    <span className="block">{children}</span>
    {note && <span className="block text-xs text-ink-500">{note}</span>}
  </span>
);

/** Label and value pairs; rows without a value are left out. */
export function Facts({ rows, className }: { rows: [label: string, value: ReactNode][]; className?: string }) {
  return (
    <dl className={cn('grid gap-2 text-sm', className)}>
      {rows.map(
        ([label, value]) =>
          value !== null &&
          value !== undefined &&
          value !== '' && (
            <div key={label} className="flex items-start justify-between gap-4">
              <dt className="shrink-0 text-ink-500">{label}</dt>
              <dd className="min-w-0 text-right font-medium break-words text-ink-900">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

interface ContactButtonsProps {
  email?: string | null;
  phone?: string | null;
  /** Subject of the e-mail that opens. */
  subject?: string;
  className?: string;
}

export function ContactButtons({ email, phone, subject, className }: ContactButtonsProps) {
  const look = buttonClass({ variant: 'outline', size: 'sm' });
  const mobile = phone && toE164(phone);
  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {email && (
        <a href={`mailto:${email}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`} className={look}>
          <Mail size={15} aria-hidden /> E-mail
        </a>
      )}
      {phone && (
        <a href={phoneHref(phone)} className={look}>
          <Phone size={15} aria-hidden /> Call
        </a>
      )}
      {mobile && (
        <a href={whatsappHref(mobile)} target="_blank" rel="noreferrer" className={look}>
          <MessageCircle size={15} aria-hidden /> WhatsApp
        </a>
      )}
    </div>
  );
}

interface FormDialogProps<T extends object> {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  form: AdminForm<T>;
  saveLabel: string;
  danger?: boolean;
  /** Enter confirms at once; only for steps that need no reading. */
  quick?: boolean;
  children: ReactNode;
}

/** A question with a few fields, e.g. a refund or a cancellation reason. Longer forms use SlideOverForm. */
export function FormDialog<T extends object>({ open, onClose, title, description, form, saveLabel, danger, quick, children }: FormDialogProps<T>) {
  const id = useId();
  const close = () => !form.saving && onClose();
  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      description={description}
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={close} disabled={form.saving}>
            Go back
          </Button>
          <Button type="submit" form={id} variant={danger ? 'danger' : 'primary'} loading={form.saving} data-autofocus={quick || undefined}>
            {saveLabel}
          </Button>
        </div>
      }
    >
      <Form id={id} form={form}>
        <div className="grid gap-4">{children}</div>
      </Form>
    </Modal>
  );
}
