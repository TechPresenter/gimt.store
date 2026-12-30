'use client';

import { CornerDownRight, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { findTab, gradient, resourceOf, TABS, type AppearanceTab, type TabKey } from '@/lib/admin/appearance/tabs';
import { useEditor } from '@/lib/admin/design/use-editor';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import type { FeatureCenter } from '@/types/appearance';
import { Combobox, type ComboItem } from '../kit/combobox';
import { useStudio } from '../design/studio-ui';
import { GROUPS, settingEntries } from './cards';
import { useAppearance } from './context';

interface Found {
  key: string;
  label: string;
  note: string;
  words: string;
  tab: TabKey;
  run: () => void;
}
const MOST = 40;

/** Finds tabs, every single setting, feature switches and actions. "/" moves the cursor here. */
export function FindSetting({ className }: { className?: string }) {
  const editor = useEditor();
  const { can } = useAdmin();
  const { open } = useStudio();
  const { openField, openTab } = useAppearance();
  const [query, setQuery] = useState('');
  const [wasUsed, setUsed] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { data: features } = useAdminData<FeatureCenter>(wasUsed && can('features') ? '/features' : null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || (event.target as Element).closest('input, textarea, select, dialog, [contenteditable=true]')) return;
      event.preventDefault();
      event.stopPropagation();
      input.current?.focus();
    };
    // Before the search of the whole panel, which listens to the same key.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);

  const all = useMemo<Found[]>(
    () => [
      ...TABS.filter(({ key }) => can(resourceOf(key))).map(({ key, label, text }) => ({ key: `tab.${key}`, label, note: text, words: '', tab: key, run: () => openTab(key) })),
      ...settingEntries(editor.schema).map(({ key, label, group, words, tab, part, field }) => ({ key, label, note: `${findTab(tab)?.label ?? ''} › ${group}`, words, tab, run: () => openField(part, field) })),
      ...ACTIONS.filter(({ needsEdit }) => editor.canEdit || !needsEdit).map(({ label, note, words, tab, anchor, dialog }) => ({ key: `action.${label}`, label, note, words, tab, run: () => (dialog ? open({ kind: dialog }) : openTab(tab, anchor)) })),
      // The ready buttons, bars and popups by their names.
      ...(['items', 'bars'] as const).flatMap((list) => editor.schema.floating_templates[list].map(({ key, label }) => ({ key: `${list}.${key}`, label, note: `Floating Settings › ${GROUPS[list].title}`, words: 'floating', tab: GROUPS[list].tab, run: () => openField('floating', list) }))),
      ...editor.schema.popup.templates.map(({ key, label }) => ({ key: `popup.${key}`, label, note: 'Floating Settings › Popups', words: 'popup', tab: 'floating' as const, run: () => openTab('floating', 'popups') })),
      ...(features?.groups.flatMap((group) =>
        group.features.map((feature) => ({ key: `feature.${feature.key}`, label: feature.label, note: `Website Features Control › ${group.label}`, words: `${feature.when_off} feature switch off on`, tab: 'features' as const, run: () => openTab('features', `feature-${feature.key}`) })),
      ) ?? []),
    ],
    [editor, features, can, open, openField, openTab],
  );
  const found = useMemo(() => search(all, query), [all, query]);
  const items: ComboItem[] = found.map(({ key, label, note, tab }) => ({ key, group: query.trim() ? undefined : 'Tabs', content: <Entry tab={findTab(tab)} label={label} note={note} /> }));

  return (
    <search className={cn('block', className)}>
      <Combobox
        inputRef={input}
        label="Find a setting"
        placeholder="Find any setting…"
        query={query}
        onQuery={setQuery}
        onOpenChange={(isOpen) => isOpen && setUsed(true)}
        items={items}
        empty={`Nothing found for “${query.trim()}”. Try “logo”, “WhatsApp” or “corners”.`}
        leading={<Search size={18} />}
        panelClass="w-[min(27rem,calc(100vw-1rem))]"
        listClass="max-h-[min(30rem,65vh)]"
        onPick={(key) => {
          setQuery('');
          input.current?.blur();
          all.find((entry) => entry.key === key)?.run();
        }}
      />
    </search>
  );
}

const Entry = ({ tab, label, note }: { tab?: AppearanceTab; label: string; note: string }) => (
  <span className="flex items-center gap-3">
    <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white" style={{ backgroundImage: tab && gradient(tab.tone) }}>
      {tab ? <tab.Icon size={16} /> : <CornerDownRight size={16} />}
    </span>
    <span className="min-w-0 leading-tight">
      <span className="block truncate font-medium text-ink-900">{label}</span>
      <span className="mt-0.5 block truncate text-xs text-ink-500">{note}</span>
    </span>
  </span>
);

const ACTIONS: { label: string; note: string; words: string; tab: TabKey; anchor?: string; dialog?: 'publish' | 'history'; needsEdit?: boolean }[] = [
  { label: 'Publish the draft', note: 'Shows your changes to visitors', words: 'live save go online', tab: 'general', dialog: 'publish', needsEdit: true },
  { label: 'Earlier versions', note: 'Look at an earlier design or bring it back', words: 'history rollback restore undo', tab: 'advanced', dialog: 'history' },
  { label: 'Ready looks', note: 'Theme Settings', words: 'theme preset template palette', tab: 'themes', anchor: 'looks' },
  { label: 'Seasonal looks', note: 'Theme Settings', words: 'diwali festival exam back to school christmas', tab: 'themes', anchor: 'season' },
  { label: 'My own looks', note: 'Theme Settings', words: 'save theme custom', tab: 'themes', anchor: 'own' },
  { label: 'Layout presets', note: 'Layout & Structure', words: 'wide compact arrangement', tab: 'layout', anchor: 'presets' },
  { label: 'Popups', note: 'Floating Settings', words: 'promotional window newsletter exit', tab: 'floating', anchor: 'popups' },
  { label: 'Pages and their sections', note: 'Website Designer', words: 'banner slider order homepage landing', tab: 'website' },
  { label: 'Custom CSS', note: 'Custom CSS & Scripts', words: 'style code', tab: 'code', anchor: 'css' },
  { label: 'Custom scripts', note: 'Custom CSS & Scripts', words: 'javascript chat widget code head', tab: 'code', anchor: 'scripts' },
  { label: 'Close the shop for visitors', note: 'Website Features Control', words: 'maintenance mode notice offline construction', tab: 'features', anchor: 'maintenance' },
  { label: 'Export the design', note: 'Advanced Settings', words: 'download backup file json', tab: 'advanced', anchor: 'transfer' },
  { label: 'Import a design', note: 'Advanced Settings', words: 'upload file json', tab: 'advanced', anchor: 'transfer', needsEdit: true },
  { label: 'Design tokens', note: 'Advanced Settings', words: 'variables values json css', tab: 'advanced', anchor: 'tokens' },
  { label: 'Back to the original design', note: 'Advanced Settings', words: 'reset default standard', tab: 'advanced', anchor: 'reset', needsEdit: true },
];

/** All words have to be somewhere. Names that begin with the text come first, then those that hold it, and the exact words before scattered ones. */
function search(all: Found[], query: string): Found[] {
  const text = query.trim().toLowerCase();
  if (!text) return all.slice(0, TABS.length);
  const words = text.split(/\s+/);
  return all
    .flatMap((entry) => {
      const label = entry.label.toLowerCase();
      const rest = `${label} ${entry.note} ${entry.words}`.toLowerCase();
      if (!words.every((word) => rest.includes(word))) return [];
      const rank = [label.startsWith(text), words.every((word) => label.includes(word)), ` ${rest}`.includes(` ${text}`)].indexOf(true);
      return [{ entry, rank: rank < 0 ? 3 : rank }];
    })
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MOST)
    .map(({ entry }) => entry);
}
