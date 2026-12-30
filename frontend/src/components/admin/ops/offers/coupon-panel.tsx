'use client';

import { Shuffle, TicketPercent } from 'lucide-react';
import { EntityPicker } from '@/components/admin/kit/entity-picker';
import { FormField, SwitchField, TextareaField, TextField } from '@/components/admin/kit/form';
import { DateTimeInput, MoneyInput, NumberInput } from '@/components/admin/kit/inputs';
import { SlideOverForm } from '@/components/admin/kit/slide-over';
import { IconButton } from '@/components/ui/button';
import { RadioCards } from '@/components/ui/choice';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import type { AdminCoupon } from '@/types/admin';
import type { CouponDraft } from './coupon-list';
import { couponSentence } from './coupon-text';

interface CouponPanelProps {
  open: boolean;
  onClose: () => void;
  coupon: CouponDraft | null;
  onSaved: () => void;
}

/** Letters and digits that cannot be mistaken for each other when typed from paper. */
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[byte % 32]).join('');

export function CouponPanel({ open, onClose, coupon, onSaved }: CouponPanelProps) {
  const options = useAdminOptions();
  const isNew = !coupon?.id;
  const form = useAdminForm({
    initial: {
      code: coupon?.code ?? '',
      title: coupon?.title ?? '',
      description: coupon?.description ?? '',
      type: coupon?.type ?? ('percent' as AdminCoupon['type']),
      value: (coupon?.value || null) as number | null,
      max_discount: coupon?.max_discount ?? null,
      min_subtotal: (coupon?.min_subtotal || null) as number | null,
      category_id: coupon?.category_id ?? null,
      first_order_only: coupon?.first_order_only ?? false,
      usage_limit: coupon?.usage_limit ?? null,
      per_user_limit: coupon ? coupon.per_user_limit : 1,
      starts_at: coupon?.starts_at ?? null,
      ends_at: coupon?.ends_at ?? null,
      is_public: coupon?.is_public ?? true,
      is_active: coupon?.is_active ?? true,
    },
    check: (values) => ({
      ...(values.code ? {} : { code: 'Enter a code.' }),
      ...(values.title.trim() ? {} : { title: 'Enter a title.' }),
      ...(values.value || values.type === 'free_shipping' ? {} : { value: 'Enter the discount.' }),
    }) as Record<string, string>,
    save: (values, saved) => (isNew ? adminApi.post<AdminCoupon>('/coupons', values) : adminApi.put<AdminCoupon>(`/coupons/${coupon.id}`, changes(saved, values))),
    savedMessage: isNew ? 'Coupon added' : 'Coupon saved',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  const { values } = form;
  const category = options.entities('category').find((entry) => entry.id === values.category_id)?.name ?? null;

  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title={isNew ? 'Add coupon' : `Edit ${coupon.code}`} saveLabel={isNew ? 'Add coupon' : 'Save'}>
      <div role="status" className="flex items-start gap-3 rounded-xl border border-dashed border-brand-300 bg-brand-50 px-4 py-3">
        <TicketPercent size={22} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
        <p className="text-sm text-ink-900">
          <b className="block font-mono font-bold tracking-wide text-brand-800">{values.code || 'CODE'}</b>
          {couponSentence(values, category)}
        </p>
      </div>
      <FormField form={form} name="code" label="Code" required hint="Letters, numbers and hyphens, for example EXAM10.">
        {(f) => (
          <Input
            value={f.value}
            disabled={f.disabled}
            maxLength={30}
            autoComplete="off"
            onChange={(e) => f.onChange(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
            trailing={<IconButton size="sm" label="Make up a code" icon={<Shuffle size={16} />} onClick={() => f.onChange(randomCode())} />}
            className="font-mono"
          />
        )}
      </FormField>
      <TextField form={form} name="title" label="Title" required maxLength={120} placeholder="10% off exam books" hint="Shown on the offers page and in the cart." />
      <RadioCards
        legend="Type of discount"
        className="gap-2 sm:grid-cols-3"
        value={values.type}
        onChange={(type) => form.patch({ type, value: null, max_discount: null })}
        options={[
          { value: 'percent', title: 'Percent' },
          { value: 'fixed', title: 'Amount' },
          { value: 'free_shipping', title: 'Free delivery' },
        ]}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {values.type === 'percent' && (
          <>
            <FormField form={form} name="value" label="Percent off" required>{(f) => <NumberInput {...f} unit="%" decimals={2} />}</FormField>
            <FormField form={form} name="max_discount" label="At most" hint="Empty = no upper limit.">{(f) => <MoneyInput {...f} />}</FormField>
          </>
        )}
        {values.type === 'fixed' && <FormField form={form} name="value" label="Amount off" required>{(f) => <MoneyInput {...f} />}</FormField>}
        <FormField form={form} name="min_subtotal" label="Minimum order value" hint="Empty = any order.">{(f) => <MoneyInput {...f} />}</FormField>
        <FormField form={form} name="category_id" label="Only for one category" hint="Includes its subcategories.">{(f) => <EntityPicker {...f} type="category" placeholder="All products" />}</FormField>
      </div>
      <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
        <FormField form={form} name="starts_at" label="Starts" hint="Empty = at once.">{(f) => <DateTimeInput {...f} />}</FormField>
        <FormField form={form} name="ends_at" label="Ends" hint="Empty = no end.">{(f) => <DateTimeInput {...f} />}</FormField>
        <FormField form={form} name="per_user_limit" label="Uses per customer" hint="Empty = as often as they like.">{(f) => <NumberInput {...f} />}</FormField>
        <FormField form={form} name="usage_limit" label="Uses in total" hint="Empty = no limit.">{(f) => <NumberInput {...f} />}</FormField>
      </div>
      <TextareaField form={form} name="description" label="Description" hint="Optional. Conditions in your own words." rows={2} max={300} />
      <div className="grid gap-4 border-t border-line pt-4">
        <SwitchField form={form} name="first_order_only" label="Only for the first order" hint="For customers who have never ordered before" />
        <SwitchField form={form} name="is_public" label="Show in the store" hint="On the offers page and product pages. Off = only people who know the code can use it." />
        <SwitchField form={form} name="is_active" label="Active" />
      </div>
    </SlideOverForm>
  );
}
