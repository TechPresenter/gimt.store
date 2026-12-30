'use client';

import { FolderOpen, Layers, Library, Megaphone, Menu, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useToast } from '@/components/providers/toast';
import { Switch } from '@/components/ui/choice';
import { Skeleton } from '@/components/ui/skeleton';
import { SmartLink } from '@/components/ui/smart-link';
import { adminApi } from '@/lib/admin/api';
import { pageName, popupTarget, sectionName, sectionsOf, sectionTarget } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { refreshShop } from '@/lib/admin/refresh-shop';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { AdminCategory, AdminCollection } from '@/types/admin';
import type { PreviewPage } from '@/types/design';
import { Loaded } from '../kit/states';
import type { TabKey } from '@/lib/admin/appearance/tabs';

interface Entry {
  key: string | number;
  name: string;
  note?: string;
  /** Levels below the top. */
  depth?: number;
  on: boolean;
  onSwitch: (on: boolean) => void;
}

const LISTS = [
  { key: 'categories', label: 'Categories', Icon: FolderOpen },
  { key: 'collections', label: 'Collections', Icon: Library },
  { key: 'menu', label: 'Menu entries', Icon: Menu },
  { key: 'sections', label: 'Sections', Icon: Layers },
  { key: 'popups', label: 'Popups', Icon: Megaphone },
] as const satisfies { key: string; label: string; Icon: LucideIcon }[];
type ListKey = (typeof LISTS)[number]['key'];

/** Switches of single entries. Each works on the value of the entry itself, the same as in its own editor. */
export function EntryLists({ onOpen }: { onOpen: (tab: TabKey) => void }) {
  const [list, setList] = useState<ListKey>('categories');
  return (
    <div className="mt-3 rounded-2xl border border-line bg-surface shadow-card">
      <div role="tablist" aria-label="Kind of entry" className="scrollbar-none flex gap-1 overflow-x-auto border-b border-line p-2">
        {LISTS.map(({ key, label, Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={list === key} onClick={() => setList(key)} className={cn('flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-[13px] font-semibold transition-colors', list === key ? 'bg-brand-600 text-on-brand' : 'text-ink-600 hover:bg-brand-50 hover:text-brand-700')}>
            <Icon size={16} aria-hidden /> {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="p-3 sm:p-4">
        {list === 'categories' && <Categories />}
        {list === 'collections' && <Collections />}
        {list === 'menu' && <MenuEntries onOpen={onOpen} />}
        {list === 'sections' && <Sections />}
        {list === 'popups' && <Popups />}
      </div>
    </div>
  );
}

function Rows({ entries, disabled, empty }: { entries: Entry[]; disabled: boolean; empty: string }) {
  if (!entries.length) return <p className="py-6 text-center text-sm text-ink-500">{empty}</p>;
  return (
    <ul className="grid gap-x-6 md:grid-cols-2 2xl:grid-cols-3">
      {entries.map(({ key, name, note, depth = 0, on, onSwitch }) => (
        <li key={key} className="flex min-h-12 items-center gap-3 border-b border-line py-1.5" style={{ paddingLeft: depth * 18 }}>
          <span className={cn('min-w-0 flex-1 leading-tight', !on && 'opacity-60')}>
            <span className={cn('block truncate text-[13.5px] text-ink-900', depth ? 'font-medium' : 'font-semibold')}>{name}</span>
            {note && <span className="mt-0.5 block truncate text-xs text-ink-500">{note}</span>}
          </span>
          <Switch hideLabel label={name} checked={on} disabled={disabled} onChange={onSwitch} className="gap-0!" />
        </li>
      ))}
    </ul>
  );
}

const Hint = ({ children }: { children: ReactNode }) => <p className="mb-2 text-[13px] text-ink-500">{children}</p>;
const Loading = () => <Skeleton className="h-48 rounded-xl" />;

/** Saves the switch of a record and shows the shop the change. The switch moves at once and goes back when the server says no. */
function useRecordSwitch(path: string, reload: () => void) {
  const toast = useToast();
  const [moved, setMoved] = useState<Record<number, boolean>>({});
  async function save(id: number, name: string, on: boolean) {
    setMoved((now) => ({ ...now, [id]: on }));
    try {
      await adminApi.put(`${path}/${id}`, { is_active: on });
      reload();
      void refreshShop();
      toast.success(`“${name}” is ${on ? 'visible' : 'hidden'}.`);
    } catch (error) {
      setMoved((now) => ({ ...now, [id]: !on }));
      toast.error(errorMessage(error));
    }
  }
  return ({ id, name, is_active }: { id: number; name: string; is_active: boolean }) => ({ key: id, name, on: moved[id] ?? is_active, onSwitch: (on: boolean) => void save(id, name, on) });
}

function Categories() {
  const { can } = useAdmin();
  const list = useAdminData<AdminCategory[]>(can('categories') ? '/categories' : null);
  const entry = useRecordSwitch('/categories', list.reload);
  const flat = (nodes: AdminCategory[], depth = 0): Entry[] =>
    nodes.flatMap((node) => [{ ...entry(node), note: `/category/${node.slug}`, depth }, ...flat(node.children, depth + 1)]);
  return (
    <Loaded of={list} skeleton={<Loading />}>
      {(nodes) => (
        <>
          <Hint>
            Works at once. Names, pictures and order are under{' '}
            <SmartLink href="/admin/categories" className="font-semibold text-brand-700 hover:underline">
              Categories
            </SmartLink>
            .
          </Hint>
          <Rows entries={flat(nodes)} disabled={!can('categories', 'edit')} empty="There are no categories yet." />
        </>
      )}
    </Loaded>
  );
}

function Collections() {
  const { can } = useAdmin();
  const list = useAdminData<AdminCollection[]>(can('categories') ? '/collections' : null, { per_page: 100 });
  const entry = useRecordSwitch('/collections', list.reload);
  return (
    <Loaded of={list} skeleton={<Loading />}>
      {(collections) => (
        <>
          <Hint>
            Works at once. What is inside is chosen under{' '}
            <SmartLink href="/admin/collections" className="font-semibold text-brand-700 hover:underline">
              Collections
            </SmartLink>
            .
          </Hint>
          <Rows entries={collections.map((collection) => ({ ...entry(collection), note: `/collection/${collection.slug}` }))} disabled={!can('categories', 'edit')} empty="There are no collections yet." />
        </>
      )}
    </Loaded>
  );
}

function MenuEntries({ onOpen }: { onOpen: (tab: TabKey) => void }) {
  const editor = useEditor();
  const items = useEditorState((state) => state.doc.header.menu.items);
  return (
    <>
      <Hint>
        Part of the draft: visitors see it when you publish. Names and order are under{' '}
        <button type="button" onClick={() => onOpen('header')} className="font-semibold text-brand-700 hover:underline">
          Header &amp; Navigation
        </button>
        .
      </Hint>
      <Rows
        entries={items.map(({ id, label, url, hidden }, i) => ({ key: id, name: label, note: url, on: !hidden, onSwitch: (on) => editor.change('header', `menu.items.${i}.hidden`, !on, `${on ? 'Showed' : 'Hid'} ${label} in the menu`) }))}
        disabled={!editor.canEdit}
        empty="The menu has no entries yet."
      />
    </>
  );
}

function Sections() {
  const editor = useEditor();
  const doc = useEditorState((state) => state.doc);
  const pages: PreviewPage[] = ['home', ...doc.pages.map(({ id }): PreviewPage => `page:${id}`)];
  const entries = pages.flatMap((page) =>
    sectionsOf(doc, page).map((section): Entry => {
      const name = sectionName(editor.schema, section);
      return { key: section.id, name, note: pageName(doc, page), on: !section.hidden, onSwitch: (on) => editor.change(sectionTarget(section.id), 'hidden', !on, `${on ? 'Showed' : 'Hid'} ${name}`) };
    }),
  );
  return (
    <>
      <Hint>Part of the draft: visitors see it when you publish.</Hint>
      <Rows entries={entries} disabled={!editor.canEdit} empty="No page has sections yet." />
    </>
  );
}

function Popups() {
  const editor = useEditor();
  const popups = useEditorState((state) => state.doc.popups);
  return (
    <>
      <Hint>Part of the draft: visitors see it when you publish.</Hint>
      <Rows
        entries={popups.map(({ id, name, title, active }) => ({ key: id, name, note: title, on: active, onSwitch: (on) => editor.change(popupTarget(id), 'active', on, `${name} ${on ? 'on' : 'off'}`) }))}
        disabled={!editor.canEdit}
        empty="There are no popups yet."
      />
    </>
  );
}
