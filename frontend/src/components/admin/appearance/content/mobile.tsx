'use client';

import { Layers, MoveHorizontal, Pin, Smartphone, Tablet, Type } from 'lucide-react';
import { useState } from 'react';
import { Switch } from '@/components/ui/choice';
import { sectionName, sectionsOf, sectionsPath, sectionTarget } from '@/lib/admin/design/document';
import { styleFields } from '@/lib/admin/design/fields';
import { getPath, joinPath, setPath } from '@/lib/admin/design/paths';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';
import type { FieldSchema, Section, SectionOverride } from '@/types/design';
import { DeviceChoice, DEVICES, ItemList, SchemaForm, type Device } from '../../design/controls';
import { emptyValues } from '../../design/controls/schema';
import { useStudio } from '../../design/studio-ui';
import { Block, Blocks, WIDE } from '../block';
import { SettingsCard } from '../settings-card';
import { Thumb } from './website';

export function MobileTab() {
  return (
    <Blocks>
      <DevicePicker />
      <Matrix Icon={Type} title="Text sizes" text="On top of the sizes chosen under Colors & Typography" fields={[['theme', 'layout.heading'], ['theme', 'layout.body']]} startsOpen />
      <Matrix Icon={MoveHorizontal} title="Distances and columns" text="Space at the edges, between sections, and products in a row" fields={[['theme', 'layout.gutter'], ['theme', 'layout.spacing'], ['theme', 'layout.listing.columns']]} startsOpen />
      <Matrix Icon={Pin} title="Header while scrolling" text="Small screens have less room: there it may come back only when scrolling up" fields={[['floating', 'sticky.header']]} />
      <SectionsPerDevice />
      <SettingsCard group="tabbar" />
      <SettingsCard group="buyBar" />
    </Blocks>
  );
}

/** Large buttons for the device that is worked on; the preview follows. */
function DevicePicker() {
  const { device, setDevice } = useStudio();
  const sizes: Record<Device, string> = { desktop: 'from 1024 px', tablet: '768 to 1023 px', phone: 'below 768 px' };
  return (
    <div role="group" aria-label="Device in the preview" className={cn('grid grid-cols-3 gap-2.5', WIDE)}>
      {DEVICES.map(({ key, plural, Icon }) => {
        const on = key === device;
        return (
          <button key={key} type="button" aria-pressed={on} onClick={() => setDevice(key)} className={cn('grid justify-items-center gap-1 rounded-2xl border p-3 text-center transition', on ? 'border-transparent bg-linear-135 from-(--tone-from) to-(--tone-to) text-white shadow-lift' : 'border-line bg-surface text-ink-900 hover:border-brand-300')}>
            <Icon size={26} strokeWidth={1.75} aria-hidden />
            <span className="text-[13px] leading-tight font-bold">{plural}</span>
            <span className={cn('text-[11.5px] leading-tight', on ? 'text-white/90' : 'text-ink-500')}>{sizes[key]}</span>
          </button>
        );
      })}
    </div>
  );
}

type Part = 'theme' | 'floating';

function fieldAt(schema: Record<Part, FieldSchema[]>, part: Part, path: string): FieldSchema | undefined {
  let fields: FieldSchema[] | undefined = schema[part];
  let found: FieldSchema | undefined;
  for (const key of path.split('.')) {
    found = fields?.find((field) => field.key === key);
    fields = found?.fields;
  }
  return found;
}

/** Settings with a value for each device, collected from all tabs. */
function Matrix({ Icon, title, text, fields, startsOpen = false }: { Icon: typeof Type; title: string; text: string; fields: [Part, string][]; startsOpen?: boolean }) {
  const editor = useEditor();
  const doc = useEditorState((state) => state.doc);
  const [isOpen, setOpen] = useState(startsOpen);
  return (
    <Block Icon={Icon} title={title} text={text} isOpen={isOpen} onOpen={setOpen}>
      <div className="grid gap-5">
        {fields.map(([part, path]) => {
          const field = fieldAt(editor.schema, part, path);
          const base = path.split('.').slice(0, -1).join('.');
          return field && <SchemaForm key={path} basePath={base} fields={[field]} value={(getPath(doc[part], base) ?? {}) as Record<string, unknown>} onChange={(at, next) => editor.change(part, at, next, field.label)} />;
        })}
      </div>
    </Block>
  );
}

/** Order, visibility and distances of the sections on small screens. */
function SectionsPerDevice() {
  const editor = useEditor();
  const doc = useEditorState((state) => state.doc);
  const page = useEditorState((state) => state.page);
  const { device, setDevice } = useStudio();
  const small = device === 'desktop' ? 'phone' : device;
  const path = sectionsPath(doc, page);
  const sections = sectionsOf(doc, page);
  const hasOwnOrder = sections.some(({ style }) => style[small]?.order);
  const ordered = hasOwnOrder ? inOrder(sections, small) : sections;
  if (!path) return null;

  const fields = editor.schema.section_style.find(({ key }) => key === small)?.fields ?? [];
  const empty = emptyValues(fields) as unknown as SectionOverride;
  /** What is changed for a small screen is seen on one. */
  const write = (label: string, change: (section: Section, override: SectionOverride) => Partial<SectionOverride>) => {
    setDevice(small);
    editor.apply(setPath(doc, path, sections.map((section) => withOverride(section, small, change(section, section.style[small] ?? empty)))), { label, merge: label });
  };

  function reorder(next: Section[]) {
    const place = new Map(next.map(({ id }, i) => [id, i + 1]));
    write(`Order on ${small}s`, ({ id }) => ({ order: place.get(id) ?? null }));
  }
  const nameOf = (section: Section) => sectionName(editor.schema, section);
  function noteOf({ hidden, devices, style }: Section) {
    if (hidden || !(devices === 'all' || devices.split('_').includes(small))) return `Not on ${small}s`;
    const count = Object.entries(style[small] ?? {}).filter(([key, value]) => key !== 'order' && value !== null).length;
    return count ? `${count} own ${count === 1 ? 'value' : 'values'}` : 'As on larger screens';
  }
  return (
    <Block
      Icon={Layers}
      title="Sections on small screens"
      text="Another order, other distances, or not at all"
      className={WIDE}
      action={
        <div role="group" aria-label="Device" className="flex gap-1 rounded-lg bg-brand-50 p-0.5">
          {([['tablet', 'Tablets', Tablet], ['phone', 'Phones', Smartphone]] as const).map(([key, label, Icon]) => (
            <button key={key} type="button" aria-label={label} title={label} aria-pressed={small === key} onClick={() => setDevice(key)} className={cn('flex size-8 items-center justify-center rounded-md', small === key ? 'bg-surface text-brand-700 shadow-card' : 'text-ink-600')}>
              <Icon size={17} aria-hidden />
            </button>
          ))}
        </div>
      }
    >
      <Switch
        checked={hasOwnOrder}
        disabled={!editor.canEdit || !sections.length}
        label={`Own order on ${small}s`}
        hint={hasOwnOrder ? 'Drag the sections. Computers keep their order.' : 'Off: the same order as on computers.'}
        onChange={(on) => (on ? reorder(sections) : write(`Order on ${small}s`, () => ({ order: null })))}
      />
      <div className="mt-3">
        <ItemList<Section>
          label={`Sections on ${small}s`}
          items={ordered}
          title={nameOf}
          note={noteOf}
          thumb={({ type }) => <Thumb type={type} />}
          onChange={reorder}
          canSort={hasOwnOrder}
          canDuplicate={false}
          canDelete={false}
          aside={(section) => <DeviceChoice compact label={`${nameOf(section)}: visible on`} value={section.devices} disabled={!editor.canEdit || section.hidden} onChange={(next) => editor.change(sectionTarget(section.id), 'devices', next, `Devices of ${nameOf(section)}`)} />}
        >
          {(section) => (
            <SchemaForm
              fields={styleFields(editor.schema, section.type, small).filter(({ key }) => key !== 'order')}
              value={(section.style[small] ?? empty) as unknown as Record<string, unknown>}
              onChange={(key, next) => {
                setDevice(small);
                editor.change(sectionTarget(section.id), joinPath('style', small), withOverride(section, small, { ...(section.style[small] ?? empty), [key]: next }).style[small], `${nameOf(section)} on ${small}s`);
              }}
            />
          )}
        </ItemList>
      </div>
    </Block>
  );
}

const inOrder = (sections: Section[], device: 'tablet' | 'phone') => sections.map((section, i) => ({ section, at: section.style[device]?.order ?? i + 1 })).sort((a, b) => a.at - b.at).map(({ section }) => section);

/** Without any value of its own the section follows the larger device again. */
function withOverride(section: Section, device: 'tablet' | 'phone', change: Partial<SectionOverride>): Section {
  const next = { ...section.style[device], ...change } as SectionOverride;
  const isEmpty = Object.values(next).every((value) => value === null || value === undefined);
  return { ...section, style: { ...section.style, [device]: isEmpty ? null : next } } as Section;
}
