'use client';

import { ColorPicker } from '@/components/admin/design/controls/color-picker';
import { ImageField } from '@/components/admin/design/controls/image-field';
import { InlineField, NumberBox } from '@/components/admin/design/controls/parts';
import { CouponField, RangeField, SelectField, ToggleField } from '@/components/admin/design/controls/simple-fields';
import { StringsField } from '@/components/admin/design/controls/strings-field';
import { RowsInput } from '@/components/admin/kit/inputs';
import { Field } from '@/components/ui/field';
import { mediaUrl } from '@/lib/media';
import type { MailFieldSchema, VariableGroup } from '@/types/email';
import { useMailForm } from './context';
import { MailHtmlField } from './html-editor';
import { MailLink } from './link-field';
import { CategoriesPicker, CategoryPicker, CollectionPicker, ProductsPicker, StatesPicker, TagsPicker, TermPicker, TermsPicker, TimePicker, WeekdaysPicker } from './pickers';
import { EVERYBODY, RulesEditor } from './rules-editor';
import { MailTextField } from './text-field';

type Values = Record<string, unknown>;

interface MailFormProps {
  fields: MailFieldSchema[];
  values: Values;
  onChange: (key: string, value: unknown) => void;
  /** Where the values stand in the document, for the errors of the server. */
  path: string;
  errors: Record<string, string>;
  /** For fields of type "rules". */
  groups?: VariableGroup[];
}

const isShown = ({ when }: MailFieldSchema, values: Values) => !when || when.in.some((allowed) => allowed === values[when.key]);

/** The form the server describes with a list of fields. */
export const MailForm = ({ fields, values, onChange, path, errors, groups }: MailFormProps) => (
  <div className="grid grid-cols-1 gap-4">
    {fields.filter((field) => isShown(field, values)).map((field) => (
      <div key={field.key} data-path={`${path}.${field.key}`} className="min-w-0">
        <FormField field={field} value={values[field.key] ?? field.default} onChange={(value) => onChange(field.key, value)} path={`${path}.${field.key}`} errors={errors} groups={groups} />
      </div>
    ))}
  </div>
);

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const amount = (value: unknown) => (typeof value === 'number' ? value : null);
const texts = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);
const ids = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number') : []);
const rows = (value: unknown) => (Array.isArray(value) ? (value as Values[]) : []);

interface FormFieldProps {
  field: MailFieldSchema;
  value: unknown;
  onChange: (value: unknown) => void;
  path: string;
  errors: Record<string, string>;
  groups?: VariableGroup[];
}

function FormField({ field, value, onChange, path, errors, groups }: FormFieldProps) {
  const { disabled, canMakeCoupons } = useMailForm();
  const { label, help, required, nullable, min = 0, max = 1_000_000 } = field;
  const error = errors[path];
  const shared = { label, help, error, required };
  // Errors inside a list, e.g. "….items.2", are shown at the list.
  const inner = Object.entries(errors).find(([key]) => key.startsWith(`${path}.`))?.[1];

  switch (field.type) {
    case 'text':
    case 'textarea':
      return <MailTextField {...shared} multiline={field.type === 'textarea'} max={field.max} value={text(value)} onChange={(next) => onChange(next === '' && nullable ? null : next)} />;
    case 'html':
      return <MailHtmlField label={label} help={help} error={error} value={text(value)} onChange={onChange} />;
    case 'range':
      return <RangeField {...shared} value={amount(value)} onChange={onChange} min={min} max={max} step={field.step} unit={field.unit} nullable={nullable} />;
    case 'number':
      return (
        <InlineField label={label} help={help} error={error} required={required}>
          <NumberBox label={label} value={amount(value)} onChange={onChange} min={min} max={max} unit={field.unit} nullable={nullable} placeholder={nullable ? 'No limit' : undefined} disabled={disabled} className="w-28" />
        </InlineField>
      );
    case 'toggle':
      return <ToggleField {...shared} value={value === true} onChange={onChange} />;
    case 'select': {
      const options = (field.options ?? []).filter((option) => canMakeCoupons || option.value !== 'personal');
      return <SelectField {...shared} name={field.key} options={options} value={typeof value === 'number' ? value : text(value)} onChange={onChange} nullable={nullable} />;
    }
    case 'color':
      return (
        <InlineField label={label} help={help} error={error}>
          <ColorPicker label={label} value={text(value) || null} onChange={onChange} nullable={nullable} emptyLabel="From your look" />
        </InlineField>
      );
    case 'image':
      return (
        <Field label={label} hint={help} error={error} required={required}>
          <ImageField label={label} value={text(value) ? mediaUrl(text(value)) : null} onChange={onChange} nullable={nullable} />
        </Field>
      );
    case 'url':
      return (
        <Field label={label} hint={help} error={error} required={required}>
          <MailLink label={label} value={text(value) || null} onChange={(url) => onChange(url ?? (nullable ? null : ''))} nullable={nullable} />
        </Field>
      );
    case 'coupon':
      return <CouponField {...shared} value={text(value) || null} onChange={(code) => onChange(code ?? '')} />;
    case 'strings':
      return <StringsField label={label} help={help} error={error ?? inner} rowErrors={{}} value={texts(value)} onChange={onChange} max={field.max} />;
    case 'list':
      return (
        <Field label={label} hint={help} error={error ?? inner}>
          <RowsInput value={rows(value)} onChange={onChange} blank={field.new_item ?? {}} noun="line" max={field.max} disabled={disabled}>
            {(row, update) => (
              <div className="grid gap-2 rounded-lg border border-line p-2.5">
                {field.fields?.map((part) => <MailTextField key={part.key} label={part.label} max={part.max} value={text(row[part.key])} onChange={(next) => update({ ...row, [part.key]: next })} />)}
              </div>
            )}
          </RowsInput>
        </Field>
      );
    case 'rules':
      return <RulesEditor value={(value ?? EVERYBODY) as typeof EVERYBODY} onChange={onChange} groups={groups ?? null} path={path} errors={errors} empty="No condition yet. Add one to ask a question." />;
    default:
      return (
        <Field label={label} hint={help} error={error ?? inner} required={required}>
          <Picker field={field} value={value} onChange={onChange} />
        </Field>
      );
  }
}

/** Fields that choose parts of the shop, people or times. */
function Picker({ field, value, onChange }: Pick<FormFieldProps, 'field' | 'value' | 'onChange'>) {
  const shared = { label: field.label, max: field.max, onChange };
  switch (field.type) {
    case 'products':
      return <ProductsPicker {...shared} value={ids(value)} />;
    case 'category':
      return <CategoryPicker {...shared} value={amount(value)} />;
    case 'categories':
      return <CategoriesPicker {...shared} value={ids(value)} />;
    case 'collection':
      return <CollectionPicker {...shared} value={amount(value)} />;
    case 'term':
      return <TermPicker {...shared} value={amount(value)} />;
    case 'terms':
      return <TermsPicker {...shared} value={ids(value)} />;
    case 'states':
      return <StatesPicker {...shared} value={texts(value)} />;
    case 'tags':
      return <TagsPicker {...shared} value={texts(value)} />;
    case 'time':
      return <TimePicker {...shared} value={text(value)} />;
    case 'weekdays':
      return <WeekdaysPicker {...shared} value={ids(value)} />;
    default:
      return null;
  }
}
