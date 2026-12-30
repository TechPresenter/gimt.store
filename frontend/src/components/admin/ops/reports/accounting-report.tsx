'use client';

import { Plus, ReceiptIndianRupee, Trash2 } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { FormField, TextField } from '@/components/admin/kit/form';
import { DateInput, MoneyInput } from '@/components/admin/kit/inputs';
import { SlideOverForm, usePanel } from '@/components/admin/kit/slide-over';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { today, type DateRange } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { date, inr, percent, plural } from '@/lib/format';
import type { AccountingReport as Report, Expense } from '@/types/admin';
import { linkClass } from '../shared';
import { ReportPage } from './report-page';

const CATEGORIES = ['Shipping', 'Packing material', 'Marketing', 'Salaries', 'Rent', 'Electricity and internet', 'Software', 'Bank charges', 'Other'];

export function AccountingReport() {
  return (
    <ReportPage<Report> title="Profit and loss" path="/reports/accounting" file="profit-and-loss">
      {({ data, range, reload }) => (
        <>
          {data.units_without_cost > 0 && (
            <Alert tone="warning" title={`${plural(data.units_without_cost, 'sold unit')} without a cost price`}>
              The profit below is too high because their cost is not known. Enter the cost price on the product page.
            </Alert>
          )}
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
            <Statement report={data} />
            <Suppliers report={data} />
          </div>
          <Expenses key={`${range.from}${range.to}`} range={range} onChange={reload} />
        </>
      )}
    </ReportPage>
  );
}

const Line = ({ label, value, sum, note }: { label: ReactNode; value: number; sum?: boolean; note?: ReactNode }) => (
  <div className={cn('flex items-baseline justify-between gap-4 px-4 py-2.5', sum ? 'bg-soft font-bold text-ink-950' : 'text-ink-900')}>
    <dt>
      {label}
      {note && <span className="block text-xs font-normal text-ink-500">{note}</span>}
    </dt>
    <dd className={cn('shrink-0 tabular-nums', value < 0 && sum && 'text-rose')}>{inr(value)}</dd>
  </div>
);

function Statement({ report }: { report: Report }) {
  const income = report.net_sales_ex_tax + report.shipping_income;
  const margin = (value: number) => (income > 0 ? `${percent(Math.round((value / income) * 100))} of income` : undefined);
  return (
    <ChartCard title="Statement" help="All amounts are without GST." flush>
      <dl className="divide-y divide-line border-t border-line text-sm">
        <Line label="Sales" note="After discounts and refunds" value={report.net_sales_ex_tax} />
        <Line label="Delivery charged to customers" value={report.shipping_income} />
        <Line label="Cost of the goods sold" value={-report.cost_of_goods} />
        <Line label="Gross profit" note={margin(report.gross_profit)} value={report.gross_profit} sum />
        {report.expenses.map((expense) => (
          <Line key={expense.category} label={expense.category} value={-expense.amount} />
        ))}
        {!report.expenses.length && <p className="px-4 py-2.5 text-ink-500">No expenses recorded in this period.</p>}
        <div className={cn('flex items-baseline justify-between gap-4 rounded-b-2xl px-4 py-4 text-lg font-extrabold', report.net_profit < 0 ? 'bg-rose-soft text-rose-ink' : 'bg-mint-soft text-mint-ink')}>
          <dt>{report.net_profit < 0 ? 'Loss' : 'Profit'}</dt>
          <dd className="tabular-nums">{inr(Math.abs(report.net_profit))}</dd>
        </div>
      </dl>
    </ChartCard>
  );
}

function Suppliers({ report }: { report: Report }) {
  const { can } = useAdmin();
  return (
    <ChartCard title="Suppliers" help="Buying stock is not an expense. It counts as cost when you sell it.">
      <dl className="grid gap-2.5 text-sm">
        {(
          [
            ['Stock bought', report.purchases_total],
            ['Paid to vendors', report.vendor_paid],
            ['Still to pay at the end of the period', report.vendor_due],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt>{label}</dt>
            <dd className="font-semibold text-ink-900">{inr(value)}</dd>
          </div>
        ))}
      </dl>
      {can('payments') && (
        <Link href="/admin/payouts" className={cn('mt-3 text-sm', linkClass)}>
          Vendor payouts
        </Link>
      )}
    </ChartCard>
  );
}

function Expenses({ range, onChange }: { range: DateRange; onChange: () => void }) {
  const { can } = useAdmin();
  const canEdit = can('reports', 'edit');
  const confirm = useConfirm();
  const panel = usePanel<null>();
  const list = useAdminList<Expense, unknown, 'category'>('/expenses', { filters: ['category'], fixed: { ...range }, perPage: 10, local: true });
  const reload = () => {
    list.reload();
    onChange();
  };

  const remove = (expense: Expense) =>
    confirm({
      title: 'Delete this expense?',
      text: `${expense.category}, ${inr(expense.amount)} on ${date(expense.expense_date)}. The profit of that period changes.`,
      confirmLabel: 'Delete expense',
      danger: true,
      run: () => adminApi.del(`/expenses/${expense.id}`).then(reload),
    });

  const columns: AdminColumn<Expense>[] = [
    { key: 'date', header: 'Date', className: 'whitespace-nowrap', cell: (e) => date(e.expense_date) },
    { key: 'category', header: 'Category', phone: 'title', cell: (e) => <span className="font-medium">{e.category}</span> },
    { key: 'note', header: 'Note', cell: (e) => e.note ?? '' },
    { key: 'amount', header: 'Amount', align: 'right', phone: 'aside', cell: (e) => <b className="font-semibold">{inr(e.amount)}</b> },
  ];
  if (canEdit) columns.push({ key: 'actions', header: '', align: 'right', cell: (e) => <IconButton size="sm" variant="danger" label={`Delete ${e.category} of ${date(e.expense_date)}`} icon={<Trash2 size={16} />} onClick={() => void remove(e)} /> });
  const add = canEdit && (
    <Button size="sm" icon={<Plus size={16} />} onClick={() => panel.show(null)}>
      Add expense
    </Button>
  );

  return (
    <ChartCard title="Expenses" action={add} flush>
      <FilterBar list={list} search="Search in notes" filters={[{ name: 'category', label: 'Category', all: 'All categories', options: CATEGORIES.map((name) => ({ value: name, label: name })) }]} />
      <DataTable caption="Expenses" columns={columns} list={list} rowKey={(e) => e.id} empty={<EmptyState compact icon={<ReceiptIndianRupee />} title="No expenses in this period" text="Add rent, salaries, packing material and other costs, so that the profit is right." action={add} />} />
      <ExpensePanel
        key={panel.key}
        open={panel.open}
        onClose={panel.close}
        day={range.to < today() ? range.to : today()}
        onSaved={() => {
          reload();
          panel.close();
        }}
      />
    </ChartCard>
  );
}

function ExpensePanel({ open, onClose, day, onSaved }: { open: boolean; onClose: () => void; day: string; onSaved: () => void }) {
  const form = useAdminForm({
    initial: { expense_date: day as string | null, category: '', amount: null as number | null, note: '' },
    save: (values) => adminApi.post<Expense>('/expenses', values),
    savedMessage: 'Expense added',
    onSaved,
  });
  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title="Add expense" saveLabel="Add expense">
      <FormField form={form} name="category" label="Category" required hint="Choose one or type your own.">
        {(f) => <Input list="expense-categories" maxLength={60} value={f.value} disabled={f.disabled} onChange={(e) => f.onChange(e.target.value)} />}
      </FormField>
      <datalist id="expense-categories">
        {CATEGORIES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField form={form} name="amount" label="Amount" required hint="Without GST if you claim it back.">
          {(f) => <MoneyInput {...f} />}
        </FormField>
        <FormField form={form} name="expense_date" label="Date" required>
          {(f) => <DateInput {...f} max={today()} />}
        </FormField>
      </div>
      <TextField form={form} name="note" label="Note" maxLength={300} placeholder="Bill number or what it was for" />
    </SlideOverForm>
  );
}
