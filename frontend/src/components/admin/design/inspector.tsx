'use client';

import { Copy, ExternalLink, Eye, EyeOff, FileText, Megaphone, MousePointerClick, Palette, PanelBottom, PanelTop, Play, RotateCcw, Save, Sparkles, Tags, TextCursorInput, Trash2, UploadCloud, X, type LucideIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { GooglePreview } from '@/components/admin/catalog/seo-fields';
import { Button, IconButton } from '@/components/ui/button';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { isFull, locate, schemaOf, targetId, targetPath, withoutId, type Target } from '@/lib/admin/design/document';
import { fieldName, findField, groupsOf, targetName, type Tab } from '@/lib/admin/design/fields';
import { getPath, isSame, joinPath } from '@/lib/admin/design/paths';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import type { LandingPage, NewSection, Popup, Section } from '@/types/design';
import { CategoryPictures, SchemaForm, TABS, tabsOf } from './controls';
import { schemaIcon } from './schema-icon';
import { useStudio, type ResetPart } from './studio-ui';
import { useRemove } from './use-remove';

/** Settings of the selected part at the right side. */
export function Inspector() {
  const target = useEditorState((state) => state.target);
  return (
    <aside aria-label="Settings" className="flex min-h-0 flex-col border-l border-line bg-surface">
      {target ? <PartSettings key={target} target={target} /> : <Tips />}
    </aside>
  );
}

const PARTS: Record<string, { Icon: LucideIcon; text: string }> = {
  theme: { Icon: Palette, text: 'Colours, fonts, buttons and animation of the whole shop' },
  header: { Icon: PanelTop, text: 'At the top of every page' },
  footer: { Icon: PanelBottom, text: 'At the bottom of every page' },
  floating: { Icon: Sparkles, text: 'Buttons and bars on every page' },
  offers: { Icon: Tags, text: 'The page /offers' },
  popup: { Icon: Megaphone, text: 'Popup' },
  page: { Icon: FileText, text: 'Name, address and search engines' },
};
const RESETTABLE: Record<string, string> = { theme: 'theme', header: 'header', footer: 'footer', floating: 'floating' };
/** Changes that can only be seen in motion. */
const MOTION = /(^|\.)entrance$/;
/** Long enough for the form to open what is around the field. */
const FOCUS_MS = 500;

function PartSettings({ target }: { target: Target }) {
  const editor = useEditor();
  const { replay, open } = useStudio();
  const doc = useEditorState((state) => state.doc);
  const focus = useEditorState((state) => state.focus);
  const problems = useEditorState((state) => state.save.problems);
  const refused = useEditorState((state) => state.save.errors);
  const { schema } = editor;
  const path = targetPath(doc, target) ?? '';
  const part = getPath(doc, path) as Record<string, unknown>;
  const [kind = ''] = target.split(':');
  const type = kind === 'section' ? (part as unknown as Section).type : null;

  // The fields depend on the type of a section only, which never changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const groups = useMemo(() => groupsOf(schema, doc, target), [schema, target]);
  const tabs = useMemo(() => TABS.filter(({ value }) => groups.some(({ fields }) => tabsOf(fields).includes(value))), [groups]);
  const errors = useMemo(
    () => Object.fromEntries(Object.entries({ ...problems, ...refused }).flatMap(([at, message]) => (locate(doc, at).target === target ? [[locate(doc, at).field, message] as const] : []))),
    [problems, refused, doc, target],
  );

  const [tab, setTab] = useState<Tab>(tabs[0]?.value ?? 'content');
  const [asked, setAsked] = useState<{ from: typeof focus; path: string | null }>({ from: null, path: null });
  if (focus && focus !== asked.from) {
    setAsked({ from: focus, path: focus.path });
    setTab(findField(groups, focus.path)?.tab ?? tab);
  }
  useEffect(() => {
    if (!asked.path) return;
    const timer = setTimeout(() => setAsked(({ from }) => ({ from, path: null })), FOCUS_MS);
    return () => clearTimeout(timer);
  }, [asked]);

  function onChange(field: string, next: unknown) {
    // An address has only small letters, numbers and hyphens, also while it is typed.
    const value = kind === 'page' && field === 'slug' ? String(next).toLowerCase().replace(/[^a-z0-9]+/g, '-') : next;
    editor.change(target, field, value, fieldName(editor, target, field));
    if (MOTION.test(field)) replay(target);
  }

  const { Icon, text } = PARTS[kind] ?? { Icon: schemaIcon(type ? schemaOf(schema, type)?.icon : undefined), text: (type && schemaOf(schema, type)?.label) ?? '' };
  const name = targetName(schema, doc, target);
  const blankStyle = type && schemaOf(schema, type)?.blank.style;

  return (
    <Tabs value={tab} defaultValue={tab} onChange={(next) => setTab(next as Tab)} className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-line px-4 pt-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
            <Icon size={19} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base leading-tight">{name}</h2>
            <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-ink-500">{text === name ? schemaOf(schema, type ?? 'hero')?.description : text}</p>
          </div>
          <IconButton size="sm" label="Close the settings" icon={<X size={18} />} onClick={() => editor.select(null)} className="-mt-1 -mr-1.5" />
        </div>
        <PartActions target={target} name={name} />
        {tabs.length > 1 ? <TabList look="underline" label="Settings" tabs={tabs.map(({ value, label }) => ({ value, label }))} className="border-b-0" /> : <div className="h-3" />}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-8">
        {tabs.map(({ value: key }) => (
          <TabPanel key={key} value={key} className="grid gap-5">
            {tab === key && (
              <>
                {groups
                  .filter(({ fields }) => tabsOf(fields).includes(key))
                  .map(({ base, fields }) => (
                    <SchemaForm key={base} basePath={base} fields={fields} tab={key} value={(base ? part[base] : part) as Record<string, unknown>} onChange={onChange} errors={errors} focusPath={asked.path} />
                  ))}
                {type === 'shop_by_category' && key === 'content' && <CategoryPictures />}
                {kind === 'page' && <PageExtras page={part as unknown as LandingPage} />}
                {blankStyle && key === 'style' && editor.canEdit && !isSame((part as unknown as Section).style, blankStyle) && (
                  <Button variant="outline" size="sm" icon={<RotateCcw size={15} />} onClick={() => editor.change(target, 'style', blankStyle, `Style of ${name}`)}>
                    Style as designed
                  </Button>
                )}
                {RESETTABLE[kind] && editor.canEdit && (
                  <Button variant="outline" size="sm" icon={<RotateCcw size={15} />} onClick={() => open({ kind: 'reset', part: kind as ResetPart })}>
                    Back to the original {RESETTABLE[kind]}
                  </Button>
                )}
              </>
            )}
          </TabPanel>
        ))}
      </div>
    </Tabs>
  );
}

/** What can be done with a section or popup as a whole. */
function PartActions({ target, name }: { target: Target; name: string }) {
  const editor = useEditor();
  const remove = useRemove();
  const { replay, open } = useStudio();
  const doc = useEditorState((state) => state.doc);
  const item = getPath(doc, targetPath(doc, target) ?? '') as Section | Popup;
  const id = targetId(target);
  const section = target.startsWith('section:') ? (item as Section) : null;
  if (!section && !target.startsWith('popup:')) return <div className="h-2" />;

  const block = section ? ({ kind: 'section', name, data: withoutId(section) as NewSection } as const) : ({ kind: 'popup', name, data: withoutId(item as Popup) } as const);
  const canCopy = section ? schemaOf(editor.schema, section.type)?.repeatable : !isFull('popups', doc.popups.length);
  return (
    <div className="my-2 -ml-1.5 flex items-center gap-0.5">
      <IconButton size="sm" label="Play the entrance animation" icon={<Play size={17} />} onClick={() => replay(target)} />
      {editor.canEdit && (
        <>
          {section && <IconButton size="sm" label={section.hidden ? 'Show this section' : 'Hide this section'} icon={section.hidden ? <EyeOff size={17} /> : <Eye size={17} />} onClick={() => editor.toggleSection(id)} className={section.hidden ? 'text-rose!' : undefined} />}
          <IconButton size="sm" label="Duplicate" icon={<Copy size={17} />} disabled={!canCopy} onClick={() => (section ? editor.copySection(id) : editor.copyPopup(id))} />
          <IconButton size="sm" label="Save for reuse" icon={<Save size={17} />} onClick={() => open({ kind: 'save-block', block })} />
          <IconButton size="sm" label="Delete" variant="danger" icon={<Trash2 size={17} />} onClick={() => remove(target)} />
        </>
      )}
    </div>
  );
}

function PageExtras({ page }: { page: LandingPage }) {
  return (
    <>
      <GooglePreview path={`/p/${page.slug}`} title={page.seo_title || `${page.title} | GIMT.Store`} description={page.seo_description ?? ''} />
      <Button variant="outline" size="sm" href={`/p/${page.slug}`} target="_blank" icon={<ExternalLink size={15} />}>
        Open the published page
      </Button>
    </>
  );
}

const TIPS: [LucideIcon, string, string][] = [
  [MousePointerClick, 'Click anything', 'Its settings open here: texts, pictures, colours, links and animation.'],
  [TextCursorInput, 'Type in the page', 'Double-click a text in the preview and write directly.'],
  [UploadCloud, 'Publish when you are happy', 'Until then only you and your team see the draft. Every change is saved by itself.'],
];

function Tips() {
  const editor = useEditor();
  return (
    <div className="flex flex-1 flex-col overflow-y-auto p-5">
      <h2 className="text-base">Settings</h2>
      <p className="mt-1 text-[13px] text-ink-500">Choose a part of the page to change it.</p>
      <ul className="mt-6 grid gap-5">
        {TIPS.map(([Icon, title, text]) => (
          <li key={title} className="flex gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <Icon size={18} aria-hidden />
            </span>
            <div>
              <h3 className="text-sm">{title}</h3>
              <p className="mt-0.5 text-[13px] leading-snug text-ink-500">{text}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-8 grid gap-2">
        <Button variant="outline" icon={<Palette size={17} />} onClick={() => editor.select('theme')}>
          Colours and fonts
        </Button>
        <Button variant="outline" icon={<PanelTop size={17} />} onClick={() => editor.select('header')}>
          Logo and menu
        </Button>
      </div>
    </div>
  );
}
