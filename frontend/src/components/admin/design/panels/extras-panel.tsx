'use client';

import { ArrowRight, Megaphone } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import type { FloatingItem } from '@/types/design';
import { FloatingIcon } from '../floating-icon';
import { PanelFrame } from '../panel-frame';
import { rulesInWords } from '../controls/rules';

const KINDS: Record<FloatingItem['kind'], string> = {
  whatsapp: 'Starts a chat',
  call: 'Calls you',
  mail: 'Writes you a mail',
  link: 'Opens a page',
  cart: 'Opens the cart',
  back_to_top: 'Back to the top of the page',
  group: 'Opens more buttons',
  social: 'Shows your social media',
};

/** Buttons and bars that float over every page, each with its switch. */
export function ExtrasPanel() {
  const editor = useEditor();
  const { items, bars } = useEditorState((state) => state.doc.floating);
  const row = (path: string, { id, name, active, rules }: Pick<FloatingItem, 'id' | 'name' | 'active' | 'rules'>, icon: ReactNode, text: string) => (
    <li key={id} className="flex items-center gap-2.5 rounded-xl border border-line py-2 pr-2.5 pl-2.5">
      <span className="flex size-8.5 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">{icon}</span>
      <button type="button" onClick={() => editor.select('floating', `${path}.name`)} className="group min-w-0 flex-1 text-left leading-tight">
        <span className="block truncate text-[13.5px] font-semibold text-ink-900 group-hover:text-brand-700">{name}</span>
        <span className="mt-0.5 block text-xs text-ink-500">
          {text}. {rulesInWords(rules)}
        </span>
      </button>
      <Switch hideLabel label={name} checked={active} disabled={!editor.canEdit} onChange={(next) => editor.change('floating', `${path}.active`, next, `${name} ${next ? 'on' : 'off'}`)} className="gap-0!" />
    </li>
  );
  return (
    <PanelFrame
      title="Extras"
      text="Small helpers on every page of the shop"
      footer={
        <Button full variant="outline" href="/admin/appearance/floating" iconRight={<ArrowRight size={16} />}>
          Add and place them
        </Button>
      }
    >
      <Group title="Buttons">{items.map((item, i) => row(`items.${i}`, item, <FloatingIcon item={item} size={18} />, KINDS[item.kind]))}</Group>
      <Group title="Bars">{bars.map((bar, i) => row(`bars.${i}`, bar, <Megaphone size={18} aria-hidden />, bar.position === 'top' ? 'Above the header' : 'At the bottom edge'))}</Group>
    </PanelFrame>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode[] }) => (
  <section className="px-2 pb-4">
    <h3 className="mb-1.5 text-[13px]">{title}</h3>
    {children.length ? <ul className="grid gap-1.5">{children}</ul> : <p className="text-[13px] text-ink-500">None yet.</p>}
  </section>
);
