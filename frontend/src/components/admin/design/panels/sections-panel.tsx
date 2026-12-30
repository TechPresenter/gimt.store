'use client';

import { ArrowDown, ArrowUp, CalendarClock, Copy, Ellipsis, Eye, EyeOff, GripVertical, Image as ImageIcon, Link2, Monitor, PanelBottom, PanelTop, Pencil, Plus, Save, Smartphone, Trash2, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { indianNow, isFull, pageName, pagePath, schemaOf, sectionHint, sectionName, sectionsOf, sectionsPath, sectionTarget, timing, withoutId } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';
import type { NewSection, Section } from '@/types/design';
import { PanelFrame } from '../panel-frame';
import { schemaIcon } from '../schema-icon';
import { useStudio } from '../studio-ui';
import { useRemove } from '../use-remove';
import { MENU_BUTTON, PartRow, ProblemSign, Sign } from './row';

export function SectionsPanel() {
  const editor = useEditor();
  const { open } = useStudio();
  const doc = useEditorState((state) => state.doc);
  const page = useEditorState((state) => state.page);
  const sections = sectionsOf(doc, page);
  const hasSections = sectionsPath(doc, page) !== null;
  const full = isFull('sections', sections.length);

  return (
    <PanelFrame
      title={pageName(doc, page)}
      text={hasSections ? `${sections.length} ${sections.length === 1 ? 'section' : 'sections'}, from top to bottom` : 'Your coupons and deals follow by themselves'}
      footer={
        hasSections &&
        editor.canEdit && (
          <>
            <Button full icon={<Plus size={18} />} disabled={full} onClick={() => open({ kind: 'library', index: indexFor(sections, editor.state.target) })}>
              Add section
            </Button>
            {full && <p className="mt-2 text-center text-[13px] text-ink-500">This page has as many sections as possible.</p>}
          </>
        )
      }
    >
      {page.startsWith('page:') && <FixedPart target={page} title="Address and Google" note={pagePath(doc, page)} Icon={Link2} />}
      <FixedPart target="header" title="Header" note="Logo, search, icons and menu" Icon={PanelTop} />
      <hr className="mx-1.5 my-1.5 border-line" />
      {!hasSections && <FixedPart target="offers" title="Title and banners" note={doc.offers.title} Icon={ImageIcon} />}
      {sections.length > 0 && <SectionList sections={sections} />}
      {hasSections && !sections.length && <p className="rounded-xl border-2 border-dashed border-brand-200 px-4 py-8 text-center text-[13px] text-ink-500">This page is empty. Add the first section with the button below.</p>}
      <hr className="mx-1.5 my-1.5 border-line" />
      <FixedPart target="footer" title="Footer" note="Promises, links, contact, payments" Icon={PanelBottom} />
    </PanelFrame>
  );
}

/** A new section goes below the selected one, or to the end. */
function indexFor(sections: Section[], target: string | null): number {
  const at = sections.findIndex(({ id }) => sectionTarget(id) === target);
  return at < 0 ? sections.length : at + 1;
}

function FixedPart({ target, ...props }: { target: string; title: string; note: string; Icon: LucideIcon }) {
  const editor = useEditor();
  const isOn = useEditorState((state) => state.target === target);
  return <PartRow {...props} isOn={isOn} onOpen={() => editor.select(target)} badges={<ProblemSign target={target} />} />;
}

function SectionList({ sections }: { sections: Section[] }) {
  const editor = useEditor();
  /** Row whose grip is held: only then can it be dragged. */
  const [held, setHeld] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; order: Section[] } | null>(null);

  function over(id: string) {
    if (!drag || drag.id === id) return;
    const from = drag.order.findIndex((section) => section.id === drag.id);
    const to = drag.order.findIndex((section) => section.id === id);
    const moved = drag.order[from];
    if (moved) setDrag({ ...drag, order: drag.order.toSpliced(from, 1).toSpliced(to, 0, moved) });
  }

  return (
    <ol aria-label="Sections of this page" className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
      {(drag?.order ?? sections).map((section) => (
        <li
          key={section.id}
          data-section={section.id}
          draggable={held === section.id}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            setDrag({ id: section.id, order: sections });
          }}
          onDragEnter={() => over(section.id)}
          onDragOver={(e) => drag && e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (drag) editor.moveSection(drag.id, drag.order.findIndex(({ id }) => id === drag.id));
          }}
          onDragEnd={() => {
            setDrag(null);
            setHeld(null);
          }}
          className={cn(drag?.id === section.id && 'opacity-45')}
        >
          <SectionRow section={section} index={sections.indexOf(section)} count={sections.length} onHold={(on) => setHeld(on ? section.id : null)} />
        </li>
      ))}
    </ol>
  );
}

function SectionRow({ section, index, count, onHold }: { section: Section; index: number; count: number; onHold: (on: boolean) => void }) {
  const editor = useEditor();
  const remove = useRemove();
  const { open } = useStudio();
  const target = sectionTarget(section.id);
  const isOn = useEditorState((state) => state.target === target);
  const type = schemaOf(editor.schema, section.type);
  const name = sectionName(editor.schema, section);
  const state = timing(section, indianNow());
  const full = isFull('sections', count);

  return (
    <PartRow
      isOn={isOn}
      onOpen={() => editor.select(target)}
      Icon={schemaIcon(type?.icon)}
      title={name}
      note={sectionHint(section) || type?.description}
      muted={state !== null}
      badges={
        <>
          {state === 'hidden' && <Sign Icon={EyeOff} text="Hidden" className="text-rose" />}
          {state === 'planned' && <Sign Icon={CalendarClock} text="Planned: visitors do not see it yet" className="text-blue-ink" />}
          {state === 'over' && <Sign Icon={TriangleAlert} text="Its end date has passed: visitors do not see it" className="text-amber-ink" />}
          {section.devices !== 'all' && <Sign Icon={section.devices.includes('desktop') ? Monitor : Smartphone} text={editor.schema.section_base.find(({ key }) => key === 'devices')?.options?.find(({ value }) => value === section.devices)?.label ?? ''} className="text-ink-500" />}
          <ProblemSign target={target} />
        </>
      }
      before={
        editor.canEdit && (
          <span aria-hidden title="Drag to another place" onPointerDown={() => onHold(true)} onPointerUp={() => onHold(false)} className="flex h-11 w-6 shrink-0 cursor-grab items-center justify-center text-ink-500/45 group-hover:text-ink-500 active:cursor-grabbing">
            <GripVertical size={16} />
          </span>
        )
      }
      after={
        editor.canEdit && (
          <>
            <IconButton
              size="sm"
              label={section.hidden ? `Show ${name}` : `Hide ${name}`}
              icon={section.hidden ? <EyeOff size={17} /> : <Eye size={17} />}
              onClick={() => editor.toggleSection(section.id)}
              className={cn('w-7!', section.hidden ? 'text-rose!' : 'text-ink-500!')}
            />
            <Dropdown
              label={`More for ${name}`}
              align="end"
              trigger={<Ellipsis size={18} aria-hidden />}
              triggerClass={MENU_BUTTON}
              items={[
                { label: 'Edit', icon: <Pencil size={16} />, onSelect: () => editor.select(target) },
                { label: 'Duplicate', icon: <Copy size={16} />, disabled: !type?.repeatable || full, onSelect: () => editor.copySection(section.id) },
                { label: 'Add a section below', icon: <Plus size={16} />, disabled: full, onSelect: () => open({ kind: 'library', index: index + 1 }) },
                { label: 'Save for reuse', icon: <Save size={16} />, onSelect: () => open({ kind: 'save-block', block: { kind: 'section', name, data: withoutId(section) as NewSection } }) },
                null,
                { label: 'Move up', icon: <ArrowUp size={16} />, disabled: index === 0, onSelect: () => editor.moveSection(section.id, 'up') },
                { label: 'Move down', icon: <ArrowDown size={16} />, disabled: index === count - 1, onSelect: () => editor.moveSection(section.id, 'down') },
                null,
                { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => remove(target) },
              ]}
            />
          </>
        )
      }
    />
  );
}
