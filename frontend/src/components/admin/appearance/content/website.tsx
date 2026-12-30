'use client';

import { Copy, ExternalLink, FileText, House, Layers, MonitorSmartphone, Pencil, Plus, Tags } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/button';
import { indianNow, isFull, pageName, pagePath, schemaOf, sectionHint, sectionName, sectionsOf, sectionsPath, sectionTarget, timing } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { setPath } from '@/lib/admin/design/paths';
import { cn } from '@/lib/cn';
import type { PreviewPage, Section, SectionType } from '@/types/design';
import { DeviceChoice, ItemList } from '../../design/controls';
import { schemaIcon } from '../../design/schema-icon';
import { useStudio } from '../../design/studio-ui';
import { Block, Blocks, WIDE } from '../block';
import { studioHref } from '../studio-href';

export function WebsiteTab() {
  const doc = useEditorState((state) => state.doc);
  const page = useEditorState((state) => state.page);
  const target = useEditorState((state) => state.target);
  return (
    <Blocks>
      <div className={cn('relative overflow-hidden rounded-2xl bg-linear-120 from-[#1e40af] via-[#4f46e5] to-[#7c3aed] p-5 text-white shadow-card', WIDE)}>
        <MonitorSmartphone size={130} strokeWidth={1} aria-hidden className="absolute -right-5 -bottom-8 opacity-20" />
        <h2 className="text-lg leading-tight text-white">Build pages by looking at them</h2>
        <p className="mt-1.5 max-w-md text-sm text-white/90">In the Website Designer you click any text, picture or button in the page and change it right there. Drag new sections in, and see every device.</p>
        <Button variant="white" icon={<Pencil size={17} />} href={target ? studioHref(doc, target) : `/admin/design?page=${encodeURIComponent(page)}`} className="mt-4">
          Open the Website Designer
        </Button>
      </div>
      <Pages />
      <Sections />
    </Blocks>
  );
}

function Pages() {
  const editor = useEditor();
  const { open } = useStudio();
  const doc = useEditorState((state) => state.doc);
  const current = useEditorState((state) => state.page);
  const pages: [PreviewPage, typeof House, boolean][] = [['home', House, true], ['offers', Tags, true], ...doc.pages.map(({ id, active }): [PreviewPage, typeof House, boolean] => [`page:${id}`, FileText, active])];
  return (
    <Block
      Icon={FileText}
      title="Pages"
      text="Choose the page you want to see and arrange"
      action={
        editor.canEdit && (
          <Button size="sm" variant="outline" icon={<Plus size={16} />} disabled={isFull('pages', doc.pages.length)} onClick={() => open({ kind: 'new-page' })}>
            New
          </Button>
        )
      }
    >
      <ul className="grid gap-1.5">
        {pages.map(([page, Icon, isActive]) => {
          const on = page === current;
          return (
            <li key={page} className={cn('flex items-center gap-1 rounded-xl border pr-1', on ? 'border-brand-400 bg-brand-50' : 'border-line hover:border-brand-300')}>
              <button type="button" aria-pressed={on} onClick={() => editor.openPage(page)} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl py-1.5 pl-3 text-left">
                <Icon size={18} aria-hidden className={on ? 'text-brand-700' : 'text-ink-500'} />
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-sm font-semibold text-ink-900">{pageName(doc, page)}</span>
                  <span className="mt-0.5 block truncate text-xs text-ink-500">{isActive ? pagePath(doc, page) : 'Switched off'}</span>
                </span>
              </button>
              <IconButton size="sm" label={`Open ${pageName(doc, page)} in the shop`} icon={<ExternalLink size={16} />} onClick={() => window.open(pagePath(doc, page), '_blank', 'noopener')} />
            </li>
          );
        })}
      </ul>
    </Block>
  );
}

function Sections() {
  const editor = useEditor();
  const { open } = useStudio();
  const doc = useEditorState((state) => state.doc);
  const page = useEditorState((state) => state.page);
  const path = sectionsPath(doc, page);
  const sections = sectionsOf(doc, page);
  const target = useEditorState((state) => state.target);
  const nameOf = (section: Section) => sectionName(editor.schema, section);
  return (
    <Block
      Icon={Layers}
      title={`Sections of ${page === 'home' ? 'the homepage' : `“${pageName(doc, page)}”`}`}
      text={path ? 'Drag them into another order, hide them, or choose the devices' : 'Coupons and deals follow here by themselves'}
      action={
        path &&
        editor.canEdit && (
          <Button size="sm" variant="outline" icon={<Plus size={16} />} disabled={isFull('sections', sections.length)} onClick={() => open({ kind: 'library', index: sections.length })}>
            Add
          </Button>
        )
      }
    >
      {path && (
        <ItemList<Section>
          label="Sections of the page"
          items={sections}
          title={nameOf}
          note={(section) => {
            const state = timing(section, indianNow());
            return state ? STATES[state] : sectionHint(section);
          }}
          thumb={(section) => <Thumb type={section.type} />}
          open={sections.find(({ id }) => sectionTarget(id) === target)?.id ?? null}
          onOpenChange={(id) => id && editor.select(sectionTarget(id))}
          onChange={(next) => editor.apply(setPath(doc, path, next), { label: 'Sections of the page' })}
          canHide
          canDuplicate={false}
          aside={(section) => <DeviceChoice compact label={`${nameOf(section)}: visible on`} value={section.devices} disabled={!editor.canEdit || section.hidden} onChange={(next) => editor.change(sectionTarget(section.id), 'devices', next, `Devices of ${nameOf(section)}`)} />}
          actions={(section) => [
            { label: 'Edit', icon: <Pencil size={16} />, href: studioHref(doc, sectionTarget(section.id)) },
            { label: 'Duplicate', icon: <Copy size={16} />, disabled: !schemaOf(editor.schema, section.type)?.repeatable, onSelect: () => editor.copySection(section.id) },
          ]}
          empty={<p className="py-4 text-center text-[13px] text-ink-500">This page is empty. Add its first section.</p>}
        />
      )}
    </Block>
  );
}

const STATES = { hidden: 'Hidden', planned: 'Planned', over: 'Its end date has passed' } as const;

export function Thumb({ type }: { type: SectionType }) {
  const { schema } = useEditor();
  const Icon = schemaIcon(schemaOf(schema, type)?.icon);
  return (
    <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
      <Icon size={18} />
    </span>
  );
}
