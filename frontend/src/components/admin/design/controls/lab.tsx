'use client';

import { useMemo, useState } from 'react';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Input, Select } from '@/components/ui/input';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { DesignState, FieldSchema, SectionType, ThemeDesign } from '@/types/design';
import { CategoryPictures, ControlsProvider, PopupTemplates, SchemaForm, SectionLibrary, SectionThumb, TABS, tabsOf, ThemePresets, type ControlsValue, type Tab } from './index';
import { emptyValues, type Values } from './schema';

const LONG = 'A very long English text that somebody pasted into a field which was made for three or four words, and यह हिन्दी में भी एक बहुत लंबा वाक्य है जो छोटे स्थान में फिट नहीं होता';
const STATES = { filled: 'Sample content', empty: 'Empty', long: 'Long and Hindi texts', errors: 'Every field with a message' } as const;
type State = keyof typeof STATES;

const setIn = (value: unknown, [key = '', ...rest]: string[], next: unknown): unknown => {
  const child = rest.length ? setIn((value as Values)[key], rest, next) : next;
  return Array.isArray(value) ? value.with(Number(key), child) : { ...(value as Values), [key]: child };
};

/** Fills every text with a long one. */
const lengthen = (value: unknown, fields: FieldSchema[]): unknown =>
  Object.fromEntries(
    Object.entries(value as Values).map(([key, inside]) => {
      const field = fields.find((one) => one.key === key);
      if (field?.type === 'text' || field?.type === 'textarea') return [key, LONG.slice(0, field.max)];
      if (field?.type === 'strings') return [key, [LONG.slice(0, 160), 'Short', 'मुफ़्त डिलीवरी']];
      if (field?.type === 'list' && field.fields) return [key, (inside as Values[]).map((item) => ({ ...item, ...(lengthen(item, field.fields ?? []) as Values) }))];
      if (field?.type === 'group' && inside) return [key, lengthen(inside, field.fields ?? [])];
      return [key, inside];
    }),
  );

const messages = (value: Values, fields: FieldSchema[], base = ''): [string, string][] =>
  fields.flatMap(({ key, type, fields: inside = [] }) => {
    const path = base + key;
    if (type === 'group' && value[key]) return messages(value[key] as Values, inside, `${path}.`);
    if (type === 'list') return [[path, 'Add at least one.'] as [string, string], ...(value[key] as Values[]).flatMap((item, i) => messages(item, inside, `${path}.${i}.`))];
    return [[path, 'Please fill this in before you publish.']];
  });

export function ControlsLab() {
  const design = useAdminData<DesignState>('/design');
  return <Loaded of={design}>{(state) => <Lab state={state} />}</Loaded>;
}

function Lab({ state: { schema, doc } }: { state: DesignState }) {
  const [query] = useState(() => new URLSearchParams(location.search));
  const [part, setPart] = useState(query.get('part') ?? 'hero');
  const [kind, setKind] = useState<State>((query.get('state') as State | null) ?? 'filled');
  const [viewer, setViewer] = useState(query.has('viewer'));
  const [width, setWidth] = useState(Number(query.get('width') ?? 360));
  const [focusPath, setFocusPath] = useState(query.get('focus'));
  const [hi, setHi] = useState(doc.hi);
  const [theme, setTheme] = useState<ThemeDesign>(doc.theme);
  const [dialog, setDialog] = useState(query.get('dialog'));
  const [log, setLog] = useState('Nothing yet');
  const [changes, setChanges] = useState(0);

  const controls = useMemo<ControlsValue>(
    () => ({
      palette: [...new Set(Object.values(theme.colors))],
      fonts: theme.fonts,
      hi,
      setHi: (english, hindi) => setHi(({ [english]: _, ...others }) => (hindi ? { ...others, [english]: hindi } : others)),
      disabled: viewer,
      schema,
      pages: doc.pages.map(({ slug, title }) => ({ slug, title })),
      popups: [{ name: 'Exam offer', selector: '#exam-offer' }],
    }),
    [theme, hi, viewer, schema, doc],
  );

  const fixed: Record<string, [FieldSchema[], Values]> = {
    theme: [schema.theme, theme as unknown as Values],
    header: [schema.header, doc.header as unknown as Values],
    footer: [schema.footer, doc.footer as unknown as Values],
    floating: [schema.floating, doc.floating as unknown as Values],
    offers_page: [schema.offers, doc.offers as unknown as Values],
    page: [schema.page, emptyValues(schema.page)],
    popup: [schema.popup.fields, (schema.popup.templates[0]?.popup ?? {}) as unknown as Values],
    section_style: [schema.section_style, (schema.sections[0]?.blank.style ?? {}) as unknown as Values],
    section_base: [schema.section_base, schema.sections[0]?.blank as unknown as Values],
  };
  const section = schema.sections.find(({ type }) => type === part);
  const [fields, sample] = fixed[part] ?? [section?.fields ?? [], (doc.home.sections.find(({ type }) => type === part)?.settings ?? section?.blank.settings ?? {}) as unknown as Values];

  return (
    <ControlsProvider value={controls}>
      <div className="grid grid-cols-1 gap-5">
        <h1 className="text-xl">Controls of the visual editor</h1>
        <div className="flex flex-wrap items-center gap-3">
          <Select aria-label="Form" className="w-60" value={part} onChange={(e) => setPart(e.target.value)} options={[...Object.keys(fixed).map((key) => ({ value: key, label: key })), ...schema.sections.map(({ type, label }) => ({ value: type, label }))]} />
          <Select aria-label="State" className="w-60" value={kind} onChange={(e) => setKind(e.target.value as State)} options={Object.entries(STATES).map(([value, label]) => ({ value, label }))} />
          <span className="w-24"><Input aria-label="Width of the form" type="number" value={width} onChange={(e) => setWidth(Number(e.target.value))} /></span>
          <span className="w-64"><Input aria-label="Field to open" placeholder="slides.1.chips.0.url" value={focusPath ?? ''} onChange={(e) => setFocusPath(e.target.value || null)} /></span>
          <Checkbox label="Viewer" checked={viewer} onChange={(e) => setViewer(e.target.checked)} />
          <Button size="sm" variant="outline" onClick={() => setDialog('library')}>Section library</Button>
          <Button size="sm" variant="outline" onClick={() => setDialog('popups')}>Popup templates</Button>
        </div>
        <output className="block truncate rounded-lg bg-surface px-3 py-2 font-mono text-xs text-ink-600" data-changes={changes}>{log}</output>
        <div className="flex flex-wrap items-start gap-6">
          <Form
            key={`${part} ${kind}`}
            width={width}
            fields={fields}
            sample={kind === 'empty' ? emptyValues(fields) : kind === 'long' ? (lengthen(sample, fields) as Values) : sample}
            hasErrors={kind === 'errors'}
            focusPath={focusPath}
            onChange={(path, next, all) => {
              setLog(`${path} = ${JSON.stringify(next)}`);
              setChanges((n) => n + 1);
              if (part === 'theme') setTheme(all as unknown as ThemeDesign);
            }}
          />
          <div className="grid min-w-0 flex-1 basis-80 gap-6">
            {part === 'theme' && <ThemePresets value={theme} onApply={setTheme} />}
            {part === 'shop_by_category' && <div style={{ width }}><CategoryPictures /></div>}
            {part === 'hero' && <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">{schema.sections.map(({ type, label }) => <li key={type} className="overflow-hidden rounded-xl border border-line bg-surface"><SectionThumb type={type} /><p className="p-2 text-xs">{label}</p></li>)}</ul>}
          </div>
        </div>
      </div>
      <SectionLibrary open={dialog === 'library'} onClose={() => setDialog(null)} usedTypes={doc.home.sections.map(({ type }): SectionType => type)} onPick={(choice) => setLog(JSON.stringify(choice))} />
      <PopupTemplates open={dialog === 'popups'} onClose={() => setDialog(null)} onPick={(popup) => setLog(JSON.stringify(popup))} />
    </ControlsProvider>
  );
}

interface FormProps {
  width: number;
  fields: FieldSchema[];
  sample: Values;
  hasErrors: boolean;
  focusPath: string | null;
  onChange: (path: string, next: unknown, all: Values) => void;
}

function Form({ width, fields, sample, hasErrors, focusPath, onChange }: FormProps) {
  const [value, setValue] = useState(sample);
  const tabs = tabsOf(fields);
  const wanted = focusPath?.split('.')[0];
  const [tab, setTab] = useState<Tab>(fields.find(({ key }) => key === wanted)?.tab ?? tabs[0] ?? 'content');
  const errors = useMemo(() => (hasErrors ? Object.fromEntries(messages(sample, fields)) : {}), [hasErrors, sample, fields]);
  return (
    <div data-form style={{ width }} className="max-w-full rounded-card border border-line bg-surface p-4">
      {tabs.length > 1 && (
        <div className="mb-4 flex gap-2">
          {TABS.filter((one) => tabs.includes(one.value)).map((one) => <Button key={one.value} size="sm" variant={one.value === tab ? 'primary' : 'outline'} onClick={() => setTab(one.value)}>{one.label}</Button>)}
        </div>
      )}
      <SchemaForm
        fields={fields}
        tab={tab}
        value={value}
        errors={errors}
        focusPath={focusPath}
        onChange={(path, next) => {
          const all = setIn(value, path.split('.'), next) as Values;
          setValue(all);
          onChange(path, next, all);
        }}
      />
    </div>
  );
}

