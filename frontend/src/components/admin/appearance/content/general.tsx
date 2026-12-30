'use client';

import { ArrowRight, Check, CircleCheckBig, CircleDashed, Compass, ListChecks, Sparkles, UploadCloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { timeAgo } from '@/lib/admin/dates';
import { isSame } from '@/lib/admin/design/paths';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { DEFAULT_DOC } from '@/lib/design/defaults';
import { fontBySlug } from '@/lib/design/fonts';
import type { DesignDoc } from '@/types/design';
import { FontText } from '../../design/controls/font-picker';
import { useStudio } from '../../design/studio-ui';
import { Block, Blocks, WIDE } from '../block';
import { useAppearance } from '../context';
import { MiniShop } from '../mini-shop';
import { SettingsCard } from '../settings-card';
import { gradient, TABS, type TabKey } from '@/lib/admin/appearance/tabs';
import { useLiveDesign } from '../use-live-design';

export const GeneralTab = () => (
  <Blocks>
    <Glance />
    <News />
    <SettingsCard group="logo" startsOpen />
    <SettingsCard group="identity" />
    <Checklist />
    <Shortcuts />
  </Blocks>
);

/** Colours and fonts of the draft, with the way to change them. */
function Glance() {
  const { openTab } = useAppearance();
  const theme = useEditorState((state) => state.doc.theme);
  const { colors, fonts } = theme;
  const swatches = [['Main colour', colors.brand], ['Highlight', colors.accent], ['Offers', colors.sale], ['Savings', colors.success], ['Stars', colors.star], ['Soft', colors.soft]] as const;
  return (
    <section aria-label="Your brand at a glance" className={`overflow-hidden rounded-2xl border border-line bg-surface shadow-card ${WIDE}`}>
      <div className="grid gap-4 p-4 sm:grid-cols-[13rem_1fr]">
        <div className="overflow-hidden rounded-xl border border-line shadow-card">
          <MiniShop theme={theme} />
        </div>
        <div className="flex min-w-0 flex-col">
          <h2 className="text-[15px] leading-snug font-bold">Your brand at a glance</h2>
          <button type="button" onClick={() => openTab('colors', 'colors')} aria-label="Change the colours" className="mt-3 flex -space-x-1.5 self-start rounded-full outline-offset-4">
            {swatches.map(([name, color]) => (
              <span key={name} title={`${name} ${color}`} className="size-9 rounded-full border-3 border-surface shadow-card" style={{ backgroundColor: color }} />
            ))}
          </button>
          <button type="button" onClick={() => openTab('colors', 'fonts')} aria-label="Change the fonts" className="mt-3 rounded-lg text-left outline-offset-4 hover:text-brand-700">
            <FontText font={fonts.heading} style={{ fontWeight: fonts.heading_weight }} className="block truncate text-xl leading-tight text-ink-950">
              {fontBySlug(fonts.heading)?.name ?? fonts.heading}
            </FontText>
            <FontText font={fonts.body} className="mt-0.5 block truncate text-sm text-ink-600">
              {`Text in ${fontBySlug(fonts.body)?.name ?? fonts.body}`}
            </FontText>
          </button>
          <div className="mt-auto flex flex-wrap gap-2 pt-3">
            <Button size="sm" onClick={() => openTab('themes', 'looks')}>
              Choose a ready look
            </Button>
            <Button size="sm" variant="outline" onClick={() => openTab('colors')}>
              Colours and fonts
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/** What the draft would change in the shop. */
function News() {
  const editor = useEditor();
  const { open, show } = useStudio();
  const { live, changes } = useLiveDesign();
  if (!changes) return <Skeleton className={`h-32 rounded-2xl ${WIDE}`} />;
  const since = live && `Published ${timeAgo(live.published_at)}${live.published_by ? ` by ${live.published_by}` : ''}.`;
  if (!changes.length) return <Block Icon={Check} title="The shop is up to date" text={`Your draft and the shop look the same. ${since ?? ''}`} className={WIDE} />;
  const count = changes.reduce((sum, { lines }) => sum + lines.length, 0);
  return (
    <Block
      Icon={Sparkles}
      title={`${count} ${count === 1 ? 'change waits' : 'changes wait'} for publishing`}
      text={since}
      className={WIDE}
      action={
        editor.canEdit && (
          <Button size="sm" icon={<UploadCloud size={16} />} onClick={() => open({ kind: 'publish' })}>
            Look and publish
          </Button>
        )
      }
    >
      <ul className="grid grid-cols-1 gap-2 text-[13px]">
        {changes.slice(0, 6).map(({ title, target, lines }) => (
          <li key={`${target ?? ''} ${title}`} className="flex items-baseline gap-2">
            <span aria-hidden className="size-1.5 shrink-0 -translate-y-0.5 rounded-full bg-[#f59e0b]" />
            <span className="min-w-0 flex-1 leading-snug wrap-anywhere">
              <strong className="font-semibold text-ink-900">{title}</strong> <span className="text-ink-500">{lines.map(({ text }) => text).join(', ')}</span>
            </span>
            {target && (
              <button type="button" onClick={() => show(target, null)} className="shrink-0 font-semibold text-brand-700 hover:underline">
                Show
              </button>
            )}
          </li>
        ))}
        {changes.length > 6 && <li className="pl-3.5 text-ink-500">and {changes.length - 6} more {changes.length === 7 ? 'part' : 'parts'}</li>}
      </ul>
    </Block>
  );
}

interface Task {
  title: string;
  text: string;
  isDone: (doc: DesignDoc) => boolean;
  tab: TabKey;
  anchor?: string;
}
/** Things worth doing once. Each looks at the draft itself, so nothing has to be ticked by hand. */
const TASKS: Task[] = [
  { title: 'Make the colours your own', text: 'Choose a ready look, or start from the colour of your brand', isDone: ({ theme }) => !isSame(theme.colors, DEFAULT_DOC.theme.colors), tab: 'themes', anchor: 'looks' },
  { title: 'Let visitors write to you', text: 'A WhatsApp button that is there on every page', isDone: ({ floating }) => floating.items.some(({ active, kind }) => active && kind === 'whatsapp'), tab: 'floating', anchor: 'items' },
  { title: 'Announce something', text: 'A bar above the shop for a sale or a new arrival', isDone: ({ floating }) => floating.bars.some(({ active }) => active), tab: 'floating', anchor: 'bars' },
  { title: 'Welcome new visitors', text: 'A popup with a coupon or the newsletter', isDone: ({ popups }) => popups.some(({ active }) => active), tab: 'floating', anchor: 'popups' },
  { title: 'Buttons for the thumb', text: 'A row at the bottom of phones: home, offers, cart, account', isDone: ({ floating }) => floating.sticky.tabs.show !== 'none', tab: 'floating', anchor: 'tabbar' },
];

function Checklist() {
  const { openTab } = useAppearance();
  const doc = useEditorState((state) => state.doc);
  const tasks = TASKS.map((task) => ({ ...task, done: task.isDone(doc) })).sort((a, b) => Number(a.done) - Number(b.done));
  const done = tasks.filter((task) => task.done).length;
  return (
    <Block Icon={ListChecks} title="Worth doing" text={done === tasks.length ? 'Everything is done. Well done!' : `${done} of ${tasks.length} are done`} className={WIDE}>
      <div aria-hidden className="mb-3 h-1.5 overflow-hidden rounded-full bg-brand-50">
        <div className="h-full rounded-full bg-linear-to-r from-(--tone-from) to-(--tone-to) transition-[width] duration-500" style={{ width: `${(done / tasks.length) * 100}%` }} />
      </div>
      <ul className="grid gap-1 @3xl:grid-cols-2">
        {tasks.map(({ title, text, done: isDone, tab, anchor }) => (
          <li key={title}>
            <button type="button" onClick={() => openTab(tab, anchor)} className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-soft">
              {isDone ? <CircleCheckBig size={20} className="shrink-0 text-mint" aria-label="Done" /> : <CircleDashed size={20} className="shrink-0 text-ink-500" aria-label="Open" />}
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block text-[13.5px] font-semibold text-ink-900">{title}</span>
                <span className="mt-0.5 block text-xs leading-snug text-ink-500">{text}</span>
              </span>
              <ArrowRight size={16} aria-hidden className="shrink-0 text-ink-500 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" />
            </button>
          </li>
        ))}
      </ul>
    </Block>
  );
}

const SHORTCUTS: TabKey[] = ['website', 'header', 'footer', 'floating', 'features', 'mobile'];

function Shortcuts() {
  const { openTab } = useAppearance();
  return (
    <Block Icon={Compass} title="Go on with" className={WIDE}>
      <ul className="grid grid-cols-2 gap-2 @xl:grid-cols-3">
        {TABS.filter(({ key }) => SHORTCUTS.includes(key)).map(({ key, label, Icon, tone }) => (
          <li key={key}>
            <button type="button" onClick={() => openTab(key)} className="flex h-full w-full items-center gap-2.5 rounded-xl border border-line p-2.5 text-left text-[13px] leading-tight font-semibold text-ink-900 transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-card">
              <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-[10px] text-white" style={{ backgroundImage: gradient(tone) }}>
                <Icon size={18} />
              </span>
              {label}
            </button>
          </li>
        ))}
      </ul>
    </Block>
  );
}
