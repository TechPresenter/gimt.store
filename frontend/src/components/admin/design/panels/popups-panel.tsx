'use client';

import { Copy, Ellipsis, Megaphone, Plus, Power, Save, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { EmptyState } from '@/components/ui/empty-state';
import { TonePill } from '@/components/admin/kit/status-pill';
import { indianNow, isFull, popupTarget, timing, withoutId } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { number } from '@/lib/format';
import type { Popup, PopupStats } from '@/types/design';
import { PanelFrame } from '../panel-frame';
import { useStudio } from '../studio-ui';
import { useRemove } from '../use-remove';
import { MENU_BUTTON, PartRow, ProblemSign } from './row';

export function PopupsPanel() {
  const editor = useEditor();
  const { open } = useStudio();
  const popups = useEditorState((state) => state.doc.popups);
  const { data: stats } = useAdminData<PopupStats>('/design/popup-stats');
  const full = isFull('popups', popups.length);
  const add = editor.canEdit && (
    <Button full={popups.length > 0} icon={<Plus size={18} />} disabled={full} onClick={() => open({ kind: 'new-popup' })}>
      New popup
    </Button>
  );

  if (!popups.length) {
    return (
      <PanelFrame title="Popups">
        <EmptyState compact icon={<Megaphone />} title="No popups yet" text="Welcome new visitors with a coupon, collect e-mail addresses or announce a sale." action={add} />
      </PanelFrame>
    );
  }
  return (
    <PanelFrame title="Popups" text="With the numbers of the last 30 days" footer={add}>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
        {popups.map((popup) => (
          <li key={popup.id}>
            <PopupRow popup={popup} stats={stats?.[popup.id]} full={full} />
          </li>
        ))}
      </ul>
    </PanelFrame>
  );
}

const STATES = { on: ['On', 'mint'], hidden: ['Off', 'gray'], planned: ['Planned', 'blue'], over: ['Ended', 'amber'] } as const;

function PopupRow({ popup, stats, full }: { popup: Popup; stats: PopupStats[string] | undefined; full: boolean }) {
  const editor = useEditor();
  const remove = useRemove();
  const { open } = useStudio();
  const target = popupTarget(popup.id);
  const isOn = useEditorState((state) => state.target === target);
  const [label, tone] = STATES[timing({ ...popup, hidden: !popup.active }, indianNow()) ?? 'on'];

  return (
    <PartRow
      isOn={isOn}
      onOpen={() => editor.select(target)}
      Icon={Megaphone}
      title={popup.name}
      note={stats?.views ? [`${number(stats.views)} seen`, popup.form !== 'none' ? `${number(stats.submits)} signed up` : `${number(stats.clicks)} clicked`].join(' · ') : 'Not seen yet'}
      badges={
        <>
          <ProblemSign target={target} />
          <TonePill tone={tone} className="px-2! py-0.5! text-xs!">
            {label}
          </TonePill>
        </>
      }
      after={
        editor.canEdit && (
          <Dropdown
            label={`More for ${popup.name}`}
            align="end"
            trigger={<Ellipsis size={18} aria-hidden />}
            triggerClass={MENU_BUTTON}
            items={[
              { label: popup.active ? 'Switch off' : 'Switch on', icon: <Power size={16} />, onSelect: () => editor.change(target, 'active', !popup.active, `${popup.active ? 'Switched off' : 'Switched on'} ${popup.name}`) },
              { label: 'Duplicate', icon: <Copy size={16} />, disabled: full, onSelect: () => editor.copyPopup(popup.id) },
              { label: 'Save for reuse', icon: <Save size={16} />, onSelect: () => open({ kind: 'save-block', block: { kind: 'popup', name: popup.name, data: withoutId(popup) } }) },
              null,
              { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => remove(target) },
            ]}
          />
        )
      }
    />
  );
}
