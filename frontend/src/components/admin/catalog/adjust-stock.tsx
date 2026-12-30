'use client';

import { ArrowRight } from 'lucide-react';
import { FormField, SelectField, TextField } from '@/components/admin/kit/form';
import { NumberInput } from '@/components/admin/kit/inputs';
import { SlideOverForm } from '@/components/admin/kit/slide-over';
import { ProductLine } from '@/components/admin/kit/entity-picker';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import { number } from '@/lib/format';
import type { InventoryRow } from '@/types/admin';

export type StockItem = Pick<InventoryRow, 'product_id' | 'name' | 'sku' | 'image' | 'stock_qty'>;

const MODES = [
  { value: 'add', label: 'Add' },
  { value: 'remove', label: 'Remove' },
  { value: 'set', label: 'Set to' },
] as const;
type Mode = (typeof MODES)[number]['value'];

/** The API refuses reasons that contradict the direction, so only fitting ones are offered. */
const REASONS: Record<Mode, { value: string; label: string }[]> = {
  add: [{ value: 'adjustment', label: 'Correction after counting' }, { value: 'purchase', label: 'Bought from a supplier' }],
  remove: [{ value: 'adjustment', label: 'Correction after counting' }, { value: 'damage', label: 'Damaged or lost' }],
  set: [{ value: 'adjustment', label: 'Stock count' }],
};

interface AdjustStockProps {
  open: boolean;
  onClose: () => void;
  product: StockItem | null;
  onSaved: (row: InventoryRow) => void;
}

/** Panel to add, remove or set the stock of one product, with the reason for the history. Mount it with a fresh key. */
export function AdjustStock({ open, onClose, product, onSaved }: AdjustStockProps) {
  const form = useAdminForm<{ mode: Mode; qty: number | null; type: string; note: string }, InventoryRow>({
    initial: { mode: 'add', qty: null, type: 'adjustment', note: '' },
    check: ({ mode, qty }) => {
      const problems: Record<string, string> = {};
      if (qty === null || (qty === 0 && mode !== 'set')) problems.qty = 'Enter how many pieces.';
      else if (mode === 'remove' && product && qty > product.stock_qty) problems.qty = `Only ${number(product.stock_qty)} in stock.`;
      return problems;
    },
    save: (values) => adminApi.post<InventoryRow>('/inventory/adjust', { ...values, product_id: product?.product_id }),
    savedMessage: 'Stock updated',
    onSaved: (row) => {
      onSaved(row);
      onClose();
    },
  });
  if (!product) return null;
  const { mode, qty } = form.values;
  const before = product.stock_qty;
  const after = qty === null ? before : mode === 'add' ? before + qty : mode === 'remove' ? before - qty : qty;

  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title="Adjust stock" saveLabel="Update stock">
      <ProductLine {...product} className="rounded-xl border border-line p-3" />
      <div role="group" aria-label="What to do" className="grid grid-cols-3 gap-1 rounded-xl bg-brand-50 p-1">
        {MODES.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={mode === option.value}
            onClick={() => form.patch({ mode: option.value, type: 'adjustment' })}
            className={cn('min-h-10 rounded-lg text-sm font-semibold transition-colors', mode === option.value ? 'bg-surface text-brand-700 shadow-card' : 'text-ink-600 hover:text-brand-700')}
          >
            {option.label}
          </button>
        ))}
      </div>
      <FormField form={form} name="qty" label={mode === 'set' ? 'Counted pieces' : 'Pieces'} required>
        {(f) => <NumberInput {...f} unit="pcs" />}
      </FormField>
      <p role="status" className="flex items-center justify-center gap-4 rounded-xl bg-soft py-3 text-center">
        <span>
          <span className="block text-xs text-ink-500">Now</span>
          <span className="text-xl font-bold text-ink-900">{number(before)}</span>
        </span>
        <ArrowRight aria-hidden size={20} className="text-ink-500" />
        <span>
          <span className="block text-xs text-ink-500">After</span>
          <span className={cn('text-xl font-bold', after < 0 ? 'text-rose' : 'text-ink-900')}>{number(after)}</span>
        </span>
      </p>
      <SelectField form={form} name="type" label="Reason" options={REASONS[mode]} hint={form.values.type === 'purchase' ? 'With a bill, use Purchases instead: it also records the cost and what you owe.' : undefined} />
      <TextField form={form} name="note" label="Note" maxLength={255} placeholder="Shelf B, counted by Ramesh" hint="Shown in the stock history." />
    </SlideOverForm>
  );
}
