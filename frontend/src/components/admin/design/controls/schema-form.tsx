'use client';

import { ChevronDown, ImagePlus, Plus } from 'lucide-react';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { MediaLibrary, type MediaFolder } from '@/components/admin/kit/media-library';
import { Switch } from '@/components/ui/choice';
import { Dropdown } from '@/components/ui/dropdown';
import { Field } from '@/components/ui/field';
import { IconOf } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { indianTime } from '@/lib/design/paint';
import { mediaUrl } from '@/lib/media';
import type { Background, FieldSchema, FooterColumn, Hex, IconRef, ImageUrl, LinkButton, LocalTime, ProductSource, ShowRules } from '@/types/design';
import { BackgroundEditor } from './background-editor';
import { ColorPicker } from './color-picker';
import { partnersOf } from './colors';
import { useControls } from './context';
import { DaysField, DeviceChoice, isDeviceChoice, PerDeviceField } from './devices';
import { FontPairs, FontPicker } from './font-picker';
import { IconPicker } from './icon-picker';
import { newId } from './ids';
import { ImageField } from './image-field';
import { ItemList } from './item-list';
import { LinkPicker, PlacePicker } from './link-picker';
import { isLook, isTint, LOOKS, TINTS } from './looks';
import { BOX, InlineField, NumberBox, Segmented } from './parts';
import { PlaceField } from './place-field';
import { ProductSourceEditor } from './product-source-editor';
import { emptyValues, errorsInside, fieldsOn, isInside, isShown, joinPath, TABS, tabsOf, type Tab, type Values } from './schema';
import { rulesInWords } from './rules';
import { ButtonField, CouponField, DateField, HtmlField, RangeField, SelectField, ToggleField } from './simple-fields';
import { hasSketches, SketchChoice } from './sketches';
import { StringsField } from './strings-field';
import { TextField } from './text-field';
import { singular } from './words';

export interface SchemaFormProps {
  fields: FieldSchema[];
  /** The object the fields belong to. */
  value: Values;
  /** `path` starts with basePath: "settings.slides.0.title". */
  onChange(path: string, next: unknown): void;
  /** Only the fields of this tab; without it all of them. */
  tab?: Tab;
  /** Messages by path, basePath included. */
  errors?: Record<string, string>;
  /** Opens what is around this field and puts the cursor in it. Set it to null in between to ask for the same field again. */
  focusPath?: string | null;
  basePath?: string;
}

interface FormValue extends Required<Pick<SchemaFormProps, 'onChange' | 'errors'>> {
  focusPath: string | null;
}
const FormContext = createContext<FormValue | null>(null);
function useForm(): FormValue {
  const form = use(FormContext);
  if (!form) throw new Error('Fields must be inside <SchemaForm>');
  return form;
}

/** The control to start in, before the small buttons beside a label. */
const FIRST = ['textarea, select, input:not([type=file]), [contenteditable=true], [role=radio][tabindex="0"]', 'button'];

/** The field a path leads to, or the nearest one around it: "source.ids" has no element of its own. */
function rowOf(root: HTMLElement, path: string): HTMLElement | null {
  for (let at = path; at; at = at.slice(0, Math.max(0, at.lastIndexOf('.')))) {
    const row = root.querySelector<HTMLElement>(`[data-path="${CSS.escape(at)}"]`);
    if (row) return row;
  }
  return null;
}

/** Form for any list of fields of the design schema, with lists and groups inside each other. */
export function SchemaForm({ fields, value, onChange, tab, errors = {}, focusPath = null, basePath = '' }: SchemaFormProps) {
  const root = useRef<HTMLDivElement>(null);
  const done = useRef<string | null>(null);

  useEffect(() => {
    if (!focusPath || done.current === focusPath) {
      if (!focusPath) done.current = null;
      return;
    }
    const row = root.current && rowOf(root.current, focusPath);
    if (!row) return;
    done.current = focusPath;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
    FIRST.map((selector) => row.querySelector<HTMLElement>(selector)).find(Boolean)?.focus({ preventScroll: true });
    if (!calm) row.animate([{ boxShadow: '0 0 0 6px rgb(139 92 246 / .28)', borderRadius: '8px' }, { boxShadow: '0 0 0 6px rgb(139 92 246 / 0)', borderRadius: '8px' }], { duration: 1400, easing: 'ease-out' });
  }, [focusPath, tab]);

  return (
    <FormContext value={{ onChange, errors, focusPath }}>
      <div ref={root}>
        <Fields fields={fieldsOn(fields, tab)} value={value} base={basePath} />
      </div>
    </FormContext>
  );
}

function Fields({ fields, value, base }: { fields: FieldSchema[]; value: Values; base: string }) {
  const shown = fields.filter((field) => isShown(field, value));
  const groups = shown.filter((field) => field.type === 'group' && !field.per_device);
  /** The first of several groups, or the only one between other fields. */
  const first = groups.length === shown.length || groups.length === 1 ? groups[0] : null;
  return (
    <div className="grid grid-cols-1 gap-4.5">
      {shown.map((field) => {
        const path = joinPath(base, field.key);
        return (
          <div key={field.key} data-path={path} className="min-w-0">
            {field.type === 'group' && !field.per_device ? <GroupField field={field} value={value[field.key] as Values | null} path={path} isAlone={shown.length === 1} startsOpen={field === first} /> : <Control field={field} value={value[field.key]} path={path} siblings={value} />}
          </div>
        );
      })}
    </div>
  );
}

/** Opens a part of the form when the field somebody asked for is inside it. */
function useOpenFor(path: string, start: boolean) {
  const { focusPath } = useForm();
  const [open, setOpen] = useState(start);
  const [seen, setSeen] = useState<string | null>(null);
  if (focusPath !== seen) {
    setSeen(focusPath);
    if (isInside(focusPath, path)) setOpen(true);
  }
  return [open, setOpen] as const;
}

// ── One field ───────────────────────────────────────────────
/** Texts only the shop owner or a search engine reads, or that are not words. */
const NOT_TRANSLATED = new Set(['name', 'slug', 'seo_title', 'seo_description', 'message', 'show_on', 'hide_on', 'popular']);
const AS_DESIGNED = /^(Leave it empty to follow your theme|Empty: (as designed|as set in the theme|the colours? of the design|the accent colour of your theme))\.$/;
const HAS_TOKEN = /\{[a-z_]+\}/;
/** Folder of the media library that new pictures go to, by the key of the field. */
const FOLDERS: Record<string, MediaFolder> = { logo: 'misc', og_image: 'pages' };

interface ControlProps {
  field: FieldSchema;
  value: unknown;
  path: string;
  /** The object the field belongs to. */
  siblings: Values;
}

function Control({ field, value, path, siblings }: ControlProps) {
  const { onChange, errors } = useForm();
  const { disabled } = useControls();
  const { key, type, label, required, nullable, max, min = 0, step, unit, options = [] } = field;
  // The empty control says it itself.
  const help = nullable && AS_DESIGNED.test(field.help ?? '') ? undefined : field.help;
  const set = (next: unknown) => onChange(path, next);
  const error = errors[path];
  const common = { label, help, error, required };
  const translatable = !NOT_TRANSLATED.has(key);

  switch (type) {
    case 'text':
    case 'textarea': {
      const text = (value as string | null) ?? '';
      if (key === 'slug' && field.when) {
        return (
          <Field label={label} hint={help} error={error} required>
            <PlacePicker kind="category" label={label} value={text || null} onChange={(place) => set(place.slug)} />
          </Field>
        );
      }
      const title = typeof siblings.title === 'string' ? siblings.title : '';
      return (
        <TextField
          {...common}
          value={text}
          max={max}
          multiline={type === 'textarea'}
          translatable={translatable}
          tokens={HAS_TOKEN.test(text) || HAS_TOKEN.test(help ?? '')}
          warning={key === 'highlight' && text.trim() && !title.toLowerCase().includes(text.trim().toLowerCase()) ? 'These words are not in the title, so nothing is highlighted.' : null}
          onChange={(next) => set(nullable && !next ? null : next)}
        />
      );
    }
    case 'strings':
      return <StringsField {...common} value={value as string[]} max={max} translatable={translatable} placeholder={/_on$/.test(key) ? '/category/' : undefined} rowErrors={Object.fromEntries(Object.entries(errors).flatMap(([at, message]) => (at.startsWith(`${path}.`) ? [[at.slice(path.length + 1), message]] : [])))} onChange={set} />;
    case 'toggle':
      return <ToggleField {...common} value={!!value} onChange={set} />;
    case 'range':
      return <RangeField {...common} value={value as number | null} onChange={set} min={min} max={max ?? 100} step={step} unit={unit} nullable={nullable} />;
    case 'number':
      return (
        <InlineField {...common}>
          <NumberBox label={label} value={value as number | null} onChange={set} min={min} max={max ?? 9999} step={step} unit={unit} nullable={nullable} disabled={disabled} className="w-24" />
        </InlineField>
      );
    case 'select':
      if (isDeviceChoice(options)) {
        return (
          <Field label={label} hint={help} error={error}>
            <DeviceChoice label={label} value={value as string} options={options} onChange={set} disabled={disabled} />
          </Field>
        );
      }
      if (hasSketches(options)) {
        return (
          <Field label={label} hint={help} error={error}>
            <SketchChoice label={label} value={value as string} options={options} onChange={set} disabled={disabled} />
          </Field>
        );
      }
      return <SelectField {...common} name={key} options={options} value={value as string | number | null} onChange={set} nullable={nullable} />;
    case 'color':
      return (
        <InlineField {...common}>
          <ColorPicker label={label} value={value as Hex | null} onChange={set} nullable={nullable} emptyLabel={/theme/.test(field.help ?? '') ? 'Theme' : 'Design'} against={partnersOf(key, siblings)} />
        </InlineField>
      );
    case 'background':
      return (
        <Field label={label} hint={help} error={error}>
          <BackgroundEditor label={label} value={value as Background | null} onChange={set} nullable={nullable} />
        </Field>
      );
    case 'font':
      return (
        <Field label={label} hint={help} error={error} required={required}>
          <FontPicker label={label} value={value as string} onChange={set} role={key === 'body' ? 'body' : 'heading'} />
        </Field>
      );
    case 'image':
      return (
        <Field label={label} hint={help} error={error} required={required}>
          <ImageField label={label} value={(value as ImageUrl | null) || null} onChange={(next) => set(next ?? (nullable ? null : ''))} nullable={nullable} emptyLabel={nullable && 'look' in siblings ? 'Picture of the design' : undefined} folder={FOLDERS[key] ?? 'banners'} cover={key === 'poster' || key === 'og_image'} />
        </Field>
      );
    case 'icon':
      return (
        <InlineField {...common}>
          <IconPicker label={label} value={(value as IconRef | null) || null} onChange={(next) => set(next ?? (nullable ? null : ''))} nullable={nullable} />
        </InlineField>
      );
    case 'url':
      // A video is a page of another site, so it is typed or pasted.
      if ('poster' in siblings) {
        return (
          <Field label={label} hint={help} error={error} required={required}>
            <Input type="url" inputMode="url" value={(value as string | null) ?? ''} maxLength={max} disabled={disabled} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => set(e.target.value.trim())} />
          </Field>
        );
      }
      return (
        <Field label={label} hint={help} error={error} required={required}>
          <LinkPicker label={label} value={(value as string | null) || null} onChange={(next) => set(next ?? (nullable ? null : ''))} nullable={nullable} />
        </Field>
      );
    case 'link_button':
      return <ButtonField {...common} value={value as LinkButton | null} onChange={set} nullable={nullable} path={path} errors={errors} />;
    case 'product_source':
      return (
        <Field label={label} hint={help} error={error ?? errors[`${path}.slug`] ?? errors[`${path}.ids`]} required={required}>
          <ProductSourceEditor label={label} value={value as ProductSource} onChange={set} />
        </Field>
      );
    case 'datetime':
      return <DateField {...common} value={value as LocalTime | null} onChange={set} nullable={nullable} isStart={key === 'starts_at'} />;
    case 'html':
      return <HtmlField {...common} value={value as string} onChange={set} />;
    case 'coupon':
      return <CouponField {...common} value={value as string | null} onChange={set} />;
    case 'html_id':
      return (
        <Field label={label} hint={help} error={error} required={required}>
          <Input value={(value as string | null) ?? ''} maxLength={max} disabled={disabled} placeholder="#my-offer" autoCapitalize="none" spellCheck={false} onChange={(e) => set(toHtmlId(e.target.value))} />
        </Field>
      );
    case 'days':
      return (
        <Field label={label} hint={help} error={error} required={required}>
          <DaysField label={label} value={value as number[]} onChange={set} disabled={disabled} />
        </Field>
      );
    case 'time':
      return (
        <InlineField {...common}>
          <input type="time" aria-label={label} value={value as string} disabled={disabled} onChange={(e) => e.target.value && set(e.target.value)} className={cn(BOX, 'h-9 px-2.5 tabular-nums')} />
        </InlineField>
      );
    case 'list':
      return <ListField field={field} value={value as Item[]} path={path} />;
    // Other groups are drawn by <GroupField>.
    case 'group':
      return field.fields?.[0]?.type === 'group' ? <PlaceField field={field} value={value as never} path={path} onChange={onChange} /> : <PerDeviceField field={field} value={value as never} path={path} onChange={onChange} />;
  }
}

const toHtmlId = (text: string) => {
  const name = text.toLowerCase().replace(/^#+/, '').replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '');
  return name ? `#${name}` : null;
};

// ── Group ───────────────────────────────────────────────────
interface GroupFieldProps {
  field: FieldSchema;
  value: Values | null;
  path: string;
  /** Nothing else is on this tab, so the group needs no frame. */
  isAlone: boolean;
  startsOpen: boolean;
}

function GroupField({ field, value, path, isAlone, startsOpen }: GroupFieldProps) {
  const { onChange, errors } = useForm();
  const { disabled } = useControls();
  const [open, setOpen] = useOpenFor(path, startsOpen);
  const fields = field.fields ?? [];
  const show = fields[0]?.key === 'show' && fields[0].type === 'toggle' ? fields[0] : null;
  // Switching a part off and on again brings its values back.
  const last = useRef<Values | null>(null);

  if (show && fields.length === 1) {
    return (
      <div data-path={joinPath(path, 'show')}>
        <ToggleField label={field.label} help={[show.label, show.help].filter(Boolean).join('. ')} value={!!value?.show} onChange={(on) => onChange(joinPath(path, 'show'), on)} />
      </div>
    );
  }
  const body = value && (
    <>
      {field.help && <p className="mb-3 text-[13px] text-ink-500">{field.help}</p>}
      {fields.some((inside) => inside.type === 'font') && (
        <div className="mb-4">
          <FontPairs
            onApply={(heading, text) => onChange(path, { ...value, heading, body: text })}
          />
        </div>
      )}
      <Fields fields={show ? fields.slice(1) : fields} value={value} base={path} />
    </>
  );
  if (isAlone) return body;

  const isOn = show ? !!value?.show : !!value;
  const count = errorsInside(errors, path);
  function toggle(on: boolean) {
    if (value) last.current = value;
    if (show) onChange(joinPath(path, 'show'), on);
    else onChange(path, on ? (last.current ?? { ...emptyValues(fields), ...(field.new_item ?? { label: 'New button', url: '/shop' }) }) : null);
    setOpen(on);
  }
  return (
    <section className={cn('rounded-xl border bg-surface', open && isOn ? 'border-brand-200' : 'border-line')}>
      <div className="flex min-h-12 items-center gap-2 pr-3">
        <h3 className="min-w-0 flex-1 text-[13px]">
          <button type="button" aria-expanded={open && isOn} disabled={!isOn} onClick={() => setOpen(!open)} className="flex min-h-12 w-full items-center gap-2 rounded-xl pl-3 text-left font-semibold text-ink-900 enabled:hover:text-brand-700">
            <ChevronDown size={16} aria-hidden className={cn('shrink-0 text-ink-500 transition-transform', !(open && isOn) && '-rotate-90', !isOn && 'opacity-0')} />
            <span className="min-w-0 flex-1 py-1.5">
              {field.label}
              {field.key === 'rules' && !open && value && <span className="mt-0.5 block text-xs leading-snug font-normal text-ink-500">{rulesInWords(value as unknown as ShowRules)}</span>}
            </span>
            {count > 0 && <span className="rounded-full bg-rose-soft px-1.5 py-0.5 text-xs font-semibold text-rose">{count} to fill in</span>}
          </button>
        </h3>
        {(show || field.nullable) && (
          <span data-path={show ? joinPath(path, 'show') : undefined}>
            <Switch hideLabel label={`${field.label}: ${show ? show.label.toLowerCase() : 'show it'}`} checked={isOn} onChange={toggle} disabled={disabled} className="gap-0!" />
          </span>
        )}
      </div>
      {open && isOn && <div className="border-t border-line px-3 pt-3.5 pb-4">{body}</div>}
    </section>
  );
}

// ── List ────────────────────────────────────────────────────
type Item = Values & { id: string; hidden?: boolean; active?: boolean };
const has = (field: FieldSchema, key: string) => !!field.fields?.some((inside) => inside.key === key);
const textOf = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Small picture of a row: its image, icon, design or colour. */
function RowThumb({ item }: { item: Item }) {
  const image = textOf(item.image);
  const icon = textOf(item.icon);
  const look = isLook(item.look) ? LOOKS[item.look] : null;
  const background = item.background as Background | null | undefined;
  const css = background?.type === 'color' ? background.color : background?.type === 'gradient' ? `linear-gradient(${background.angle}deg,${background.from ?? '#37369a'},${background.to ?? '#6488dc'})` : look?.css;
  const picture = image || look?.image;
  if (!picture && !icon && !css) return null;
  const [soft, strong] = isTint(item.tint) ? TINTS[item.tint] : [typeof item.tint === 'string' ? item.tint : undefined, undefined];
  return (
    <span aria-hidden style={{ background: css ?? soft, color: strong }} className={cn('flex h-9 shrink-0 items-center justify-center overflow-hidden rounded-lg', look ? 'w-13' : 'w-9', !css && !soft && 'border border-line bg-soft text-brand-700')}>
      {picture ? <MediaImage src={picture} alt="" width={64} height={48} className="size-full object-contain p-0.5" /> : icon && <IconOf icon={icon as IconRef} size={20} />}
    </span>
  );
}

/** State of a row, or its next text after the title. */
function noteOf(item: Item, title: string): ReactNode {
  const now = Date.now();
  const at = (time: unknown) => (textOf(time) ? indianTime(time as LocalTime).getTime() : null);
  const [from, until] = [at(item.starts_at), at(item.ends_at)];
  if (item.hidden) return 'Hidden';
  if (item.active === false) return 'Switched off';
  if (until !== null && until <= now) return <span className="text-amber-ink">Its end date has passed</span>;
  if (from !== null && from > now) return <span className="text-brand-700">Planned</span>;
  const cta = item.cta as LinkButton | null | undefined;
  if (item.rules) return rulesInWords(item.rules as ShowRules);
  return [item.subtitle, item.text, item.answer, item.value, cta?.url, item.url].map(textOf).find((text) => text && text !== title);
}

function ListField({ field, value: items, path }: { field: FieldSchema; value: Item[]; path: string }) {
  const { onChange, errors, focusPath } = useForm();
  const { schema, disabled } = useControls();
  const [open, setOpen] = useState<string | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const [isPicking, setPicking] = useState(false);
  if (focusPath !== seen) {
    setSeen(focusPath);
    if (isInside(focusPath, path)) {
      const at = Number(focusPath?.slice(path.length + 1).split('.')[0] || NaN);
      if (items[at]) setOpen(items[at].id);
    }
  }
  const noun = singular(field.label);
  const isColumns = !field.fields;
  const columnOf = (item: Item) => (isColumns ? schema.footer_columns[item.type as FooterColumn['type']] : null);
  const titleOf = (item: Item, i: number) => textOf(item[field.title_key ?? 'title']) || columnOf(item)?.label || `${noun[0]?.toUpperCase()}${noun.slice(1)} ${i + 1}`;
  const isFull = items.length >= (field.max ?? Infinity);
  const isGallery = !!field.fields?.some(({ key, type, required }) => key === 'image' && type === 'image' && required);

  function add(...fresh: Values[]) {
    const rows = fresh.map((item) => ({ ...structuredClone(item), id: newId() }));
    onChange(path, [...items, ...rows].slice(0, field.max));
    setOpen(rows.length === 1 ? (rows[0]?.id ?? null) : null);
  }

  return (
    <Field label={field.label} hint={field.help} error={errors[path]} aside={items.length > 0 && <span className="text-xs text-ink-500 tabular-nums">{field.max && items.length > field.max * 0.6 ? `${items.length} of ${field.max}` : items.length}</span>}>
      <ItemList<Item>
        label={field.label}
        items={items}
        onChange={(next) => onChange(path, next)}
        open={open}
        onOpenChange={setOpen}
        title={titleOf}
        note={(item, i) => columnOf(item)?.label ?? noteOf(item, titleOf(item, i))}
        thumb={(item) => <RowThumb item={item} />}
        problems={(_, i) => errorsInside(errors, joinPath(path, i))}
        canHide={has(field, 'hidden')}
        canSwitch={has(field, 'active')}
        max={field.max}
        onAdd={field.new_item && !isGallery ? () => add(field.new_item ?? {}) : undefined}
        addLabel={`Add ${noun}`}
        empty={<p className="rounded-xl bg-brand-50/60 px-3 py-4 text-center text-[13px] text-ink-600">Nothing here yet.</p>}
      >
        {(item, i) => <ItemForm fields={columnOf(item)?.fields ?? field.fields ?? []} item={item} path={joinPath(path, i)} />}
      </ItemList>
      {isColumns && !disabled && !isFull && (
        <Dropdown
          label="Add column"
          trigger={
            <>
              <Plus size={16} aria-hidden /> Add column
            </>
          }
          triggerClass={ADD}
          items={Object.entries(schema.footer_columns).map(([type, { label, blank }]) => ({ key: type, label, onSelect: () => add(blank) }))}
        />
      )}
      {isGallery && !disabled && !isFull && (
        <button type="button" onClick={() => setPicking(true)} className={ADD}>
          <ImagePlus size={16} aria-hidden /> Add pictures
        </button>
      )}
      <MediaLibrary open={isPicking} onClose={() => setPicking(false)} folder="banners" multiple onPick={(picked) => add(...picked.map((picture) => ({ ...field.new_item, image: mediaUrl(picture.path) ?? '', ...(field.title_key === 'alt' ? { alt: picture.alt ?? '' } : {}) })))} />
    </Field>
  );
}
const ADD = 'mt-2 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-brand-300 px-3 text-[13px] font-semibold text-brand-700 transition-colors hover:border-brand-500 hover:bg-brand-50';

/** Fields of an opened row, with small tabs of their own when there are many. `hidden` and `active` are the eye button and the switch of the row. */
function ItemForm({ fields: all, item, path }: { fields: FieldSchema[]; item: Item; path: string }) {
  const { focusPath } = useForm();
  const fields = all.filter(({ key }) => key !== 'hidden' && key !== 'active');
  const tabs = tabsOf(fields);
  const [tab, setTab] = useState<Tab>(tabs[0] ?? 'content');
  const [seen, setSeen] = useState<string | null>(null);
  if (focusPath !== seen) {
    setSeen(focusPath);
    const key = isInside(focusPath, path) ? focusPath?.slice(path.length + 1).split('.')[0] : undefined;
    const wanted = tabs.find((other) => fieldsOn(fields, other).some((field) => field.key === key));
    if (wanted) setTab(wanted);
  }
  if (tabs.length < 2) return <Fields fields={fields} value={item} base={path} />;
  return (
    <>
      <Segmented label="Settings of this entry" value={tab} onChange={setTab} options={TABS.filter(({ value }) => tabs.includes(value))} className="mb-4" />
      <Fields fields={fieldsOn(fields, tab)} value={item} base={path} />
    </>
  );
}
