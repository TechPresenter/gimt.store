'use client';

import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea, type SelectOption } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import type { AdminForm, Path, ValueAt } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import { Hint } from './hint';

/** What a control inside <FormField> gets. A method, not a function property: see inputs.tsx. */
export interface Binding<V> {
  value: V;
  onChange(value: V): void;
  disabled?: boolean;
}

interface FieldProps<T extends object, P extends Path<T>> {
  form: AdminForm<T>;
  /** "name" or "book.isbn13"; also where the API's error for this field appears. */
  name: P;
  label: ReactNode;
  hint?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  aside?: ReactNode;
  className?: string;
}

/** Errors of list fields come as "images.0.path"; show the first below the list. */
const errorAt = (errors: Record<string, string>, name: string) => errors[name] ?? Object.entries(errors).find(([path]) => path.startsWith(`${name}.`))?.[1];

/** <FormField form={form} name="price" label="Selling price" required>{(f) => <MoneyInput {...f} />}</FormField> */
export function FormField<T extends object, P extends Path<T>>({ form, name, children, disabled, ...field }: FieldProps<T, P> & { children: (binding: Binding<ValueAt<T, P>>) => ReactNode }) {
  return (
    <Field {...field} error={errorAt(form.errors, name)}>
      {children({ value: form.get(name), onChange: (value) => form.set(name, value), disabled: disabled || form.saving })}
    </Field>
  );
}

type Native<C extends 'input' | 'textarea' | 'select'> = Omit<ComponentProps<C>, 'form' | 'name' | 'value' | 'onChange' | 'className' | 'children'>;

const asText = (binding: Binding<unknown>) => ({
  value: String(binding.value ?? ''),
  disabled: binding.disabled,
  onChange: (e: { target: { value: string } }) => binding.onChange(e.target.value),
});

const split = <T extends object, P extends Path<T>, R extends FieldProps<T, P>>({ form, name, label, hint, required, disabled, aside, className, ...rest }: R) => ({
  field: { form, name, label, hint, required, disabled, aside, className },
  rest,
});

export function TextField<T extends object, P extends Path<T>>(props: FieldProps<T, P> & Native<'input'>) {
  const { field, rest } = split<T, P, typeof props>(props);
  return <FormField {...field}>{(f) => <Input {...rest} {...asText(f)} />}</FormField>;
}

/** A mobile number with the flag of its country. */
export function PhoneField<T extends object, P extends Path<T>>(props: FieldProps<T, P> & Omit<Native<'input'>, 'type'>) {
  const { field, rest } = split<T, P, typeof props>(props);
  return <FormField {...field}>{(f) => <PhoneInput {...rest} {...asText(f)} />}</FormField>;
}

/** With `max` it counts letters, which helps with search engine texts. */
export function TextareaField<T extends object, P extends Path<T>>({ max, ...props }: FieldProps<T, P> & Native<'textarea'> & { max?: number }) {
  const { field, rest } = split<T, P, typeof props>(props);
  const length = String(props.form.get(props.name) ?? '').length;
  return (
    <FormField {...field} aside={max ? <span className={cn('text-xs', length > max ? 'font-semibold text-rose' : 'text-ink-500')}>{length} / {max}</span> : field.aside}>
      {(f) => <Textarea {...rest} {...asText(f)} />}
    </FormField>
  );
}

/** For text values. For ids use an EntityPicker. */
export function SelectField<T extends object, P extends Path<T>>({ options, placeholder, ...props }: FieldProps<T, P> & Native<'select'> & { options: readonly (SelectOption | string)[]; placeholder?: string }) {
  const { field, rest } = split<T, P, typeof props>(props);
  return <FormField {...field}>{(f) => <Select {...rest} {...asText(f)} options={options} placeholder={placeholder} />}</FormField>;
}

export function SwitchField<T extends object, P extends Path<T>>({ form, name, label, hint, disabled, className }: Omit<FieldProps<T, P>, 'required' | 'aside'>) {
  const error = errorAt(form.errors, name);
  return (
    <div className={className}>
      <Switch label={label} hint={hint} checked={!!form.get(name)} onChange={(on) => form.set(name, on as ValueAt<T, P>)} disabled={disabled || form.saving} />
      {error && (
        <p role="alert" className="mt-1.5 text-[13px] font-medium text-rose">
          {error}
        </p>
      )}
    </div>
  );
}

/** The <form> element: Enter saves, and messages come from useAdminForm instead of the browser. */
export function Form<T extends object>({ form, children, ...props }: Omit<ComponentProps<'form'>, 'onSubmit'> & { form: AdminForm<T> }) {
  return (
    <form {...props} noValidate onSubmit={(e) => void form.submit(e)}>
      {form.error && (
        <Alert tone="error" className="mb-4">
          {form.error}
        </Alert>
      )}
      {children}
    </form>
  );
}

interface FormSectionProps {
  title: ReactNode;
  icon?: LucideIcon;
  description?: ReactNode;
  /** Shown behind the small “i”, for what has to be known only once. Needs a title of plain text. */
  help?: string;
  action?: ReactNode;
  /** Two columns from tablet width; let a field span both with className="md:col-span-2". */
  columns?: 1 | 2;
  className?: string;
  children: ReactNode;
}

/** A card with a heading and its fields. */
export function FormSection({ title, icon: Icon, description, help, action, columns = 1, className, children }: FormSectionProps) {
  return (
    <Card className={className}>
      <div className="mb-4.5 flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2.5">
          {Icon && <Icon aria-hidden size={20} className="shrink-0 text-accent" />}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-[16.5px] leading-snug font-bold tracking-[-0.01em]">{title}</h2>
              {help && <Hint label={String(title)} text={help} />}
            </div>
            {description && <p className="mt-0.5 text-[13px] text-ink-500">{description}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className={cn('grid gap-4', columns === 2 && 'md:grid-cols-2')}>{children}</div>
    </Card>
  );
}

/** Two columns: the form on the left, settings such as status and picture on the right. */
export const FormLayout = ({ aside, children }: { aside: ReactNode; children: ReactNode }) => (
  <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
    <div className="grid min-w-0 gap-4">{children}</div>
    <div className="grid min-w-0 gap-4">{aside}</div>
  </div>
);

interface SaveBarProps<T extends object> {
  form: AdminForm<T>;
  saveLabel?: string;
  /** Extra buttons on the left, e.g. "Delete". */
  children?: ReactNode;
  /** Saving is possible without changes, for new records. */
  always?: boolean;
}

/** Sticks to the bottom of the window. Put it last inside <Form>. */
export function SaveBar<T extends object>({ form, saveLabel = 'Save changes', children, always }: SaveBarProps<T>) {
  return (
    <div className="sticky bottom-0 z-20 -mx-4 mt-4 flex flex-wrap items-center gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:-mx-6 lg:px-6">
      {children}
      <div className="ml-auto flex items-center gap-3">
        <p role="status" className="text-[13px] text-ink-500 max-sm:sr-only">
          {form.dirty ? 'You have unsaved changes' : ''}
        </p>
        {form.dirty && (
          <Button variant="outline" onClick={() => form.reset()} disabled={form.saving}>
            Discard
          </Button>
        )}
        <Button type="submit" loading={form.saving} disabled={!form.dirty && !always}>
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}
