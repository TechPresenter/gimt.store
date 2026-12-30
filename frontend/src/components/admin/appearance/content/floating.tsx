'use client';

import { Copy, MapPin, Megaphone, Pencil, Plus, Rocket, Save } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { indianNow, isFull, popupTarget, timing, withoutId } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import { inkOn } from '@/lib/design/color';
import { number } from '@/lib/format';
import type { AnnouncementBar, FloatingItem, Popup, PopupStats } from '@/types/design';
import { DrawnDevice, drawnScale, DEVICES, ItemList, newId, placeStyle, type Device } from '../../design/controls';
import { placeAt } from '../../design/controls/place-field';
import { FloatingIcon } from '../../design/floating-icon';
import { useStudio } from '../../design/studio-ui';
import { Block, Blocks, WIDE } from '../block';
import { SettingsCard } from '../settings-card';
import { studioHref } from '../studio-href';

export const FloatingTab = () => (
  <Blocks>
    <Map />
    <SettingsCard group="items" startsOpen before={<Ready kind="items" />} />
    <SettingsCard group="bars" before={<Ready kind="bars" />} />
    <Popups />
    <SettingsCard group="tabbar" />
    <SettingsCard group="buyBar" />
    <SettingsCard group="sticky" />
  </Blocks>
);

const KIND_COLORS: Partial<Record<FloatingItem['kind'], string>> = { whatsapp: '#1faa53', call: '#2563eb', social: '#db2777' };
const covers = (devices: string, device: Device) => devices === 'all' || devices.split('_').includes(device);
/** Distance between two buttons of the same corner in the drawing. */
const STACK = 24;

/** Where everything sits on a computer, tablet and phone. Buttons can be dragged to another corner. */
function Map() {
  const { device, setDevice } = useStudio();
  const { items, bars, sticky } = useEditorState((state) => state.doc.floating);
  const editor = useEditor();
  const shown = items.filter(({ active, rules }) => active && covers(rules.devices, device));
  const lines = bars.filter(({ active, rules }) => active && covers(rules.devices, device));
  const hasTabs = sticky.tabs.show !== 'none' && covers(sticky.tabs.show, device);
  const summary = [shown.length ? `${shown.length} ${shown.length === 1 ? 'button' : 'buttons'}` : null, lines.length ? `${lines.length} ${lines.length === 1 ? 'bar' : 'bars'}` : null, hasTabs ? 'buttons at the bottom edge' : null].filter(Boolean);
  return (
    <Block Icon={MapPin} title="Where everything sits" text={summary.length ? `On this device: ${summary.join(', ')}` : 'Nothing floats on this device yet'} className={WIDE}>
      <div role="tablist" aria-label="Device" className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-brand-50 p-1">
        {DEVICES.map(({ key, name, Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={key === device} onClick={() => setDevice(key)} className={cn('flex h-9 items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold', key === device ? 'bg-surface text-brand-700 shadow-card' : 'text-ink-600 hover:text-brand-700')}>
            <Icon size={16} aria-hidden /> {name}
          </button>
        ))}
      </div>
      <div className="flex justify-center rounded-xl bg-linear-135 from-(--tone-from)/12 to-(--tone-to)/25 p-4">
        <DrawnDevice device={device} className="shadow-lift">
          {lines
            .filter(({ position }) => position === 'top')
            .map(({ id }) => (
              <span key={id} aria-hidden className="relative block h-2 bg-[#f59e0b]" />
            ))}
          {hasTabs && (
            <span aria-hidden className="absolute inset-x-0 bottom-0 flex h-5 items-center justify-around border-t border-line bg-surface">
              {sticky.tabs.items.map(({ id }, i) => (
                <span key={id} className={cn('size-2 rounded-full', i ? 'bg-ink-500/40' : 'bg-brand-600')} />
              ))}
            </span>
          )}
          {lines
            .filter(({ position }) => position === 'bottom')
            .map(({ id }) => (
              <span key={id} aria-hidden className={cn('absolute inset-x-0 h-2 bg-[#f59e0b]', hasTabs ? 'bottom-5' : 'bottom-0')} />
            ))}
          {shown.map((item) => {
            const stack = shown.filter((other) => other.place[device].corner === item.place[device].corner);
            const isTop = item.place[device].corner.startsWith('top') || item.place[device].corner.startsWith('middle');
            const at = isTop ? stack.indexOf(item) : stack.length - 1 - stack.indexOf(item);
            return <Marker key={item.id} item={item} device={device} index={items.indexOf(item)} shift={(isTop ? 1 : -1) * at * STACK - (hasTabs && !isTop ? 20 : 0)} place={stack[0]?.place[device] ?? item.place[device]} disabled={!editor.canEdit} />;
          })}
        </DrawnDevice>
      </div>
      {shown.length > 0 && <p className="mt-2.5 text-center text-xs text-ink-500">Drag a button to another corner, or click it to change it.</p>}
    </Block>
  );
}

function Marker({ item, device, index, shift, place, disabled }: { item: FloatingItem; device: Device; index: number; shift: number; place: FloatingItem['place'][Device]; disabled: boolean }) {
  const editor = useEditor();
  const button = useRef<HTMLButtonElement>(null);
  const [drag, setDrag] = useState<{ x: number; y: number; moved: boolean } | null>(null);
  const path = `items.${index}.place.${device}`;

  function onUp(event: PointerEvent) {
    const box = button.current?.parentElement?.getBoundingClientRect();
    setDrag(null);
    if (!drag?.moved || !box) return editor.select('floating', `items.${index}.label`, false);
    const scale = drawnScale(device);
    editor.change('floating', path, placeAt((event.clientX - box.left) / scale, (event.clientY - box.top) / scale, device, 200), `Place of ${item.name}`);
  }
  return (
    <button
      ref={button}
      type="button"
      title={`${item.name}: drag it, or click to change it`}
      aria-label={`${item.name}, ${place.corner.replace('-', ' ')}. Change it`}
      onClick={(e) => e.detail === 0 && editor.select('floating', `items.${index}.label`, false)}
      onPointerDown={(e) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ x: 0, y: 0, moved: false });
      }}
      onPointerMove={(e) => drag && setDrag({ x: drag.x + e.movementX, y: drag.y + e.movementY, moved: drag.moved || Math.abs(drag.x) + Math.abs(drag.y) > 3 })}
      onPointerUp={onUp}
      onPointerCancel={() => setDrag(null)}
      style={{ ...placeStyle(place, drawnScale(device)), backgroundColor: item.background ?? KIND_COLORS[item.kind] ?? 'var(--color-brand-600)', color: item.color ?? (item.background ? inkOn(item.background) : '#ffffff'), transform: `translate(${drag?.x ?? 0}px,${(drag?.y ?? 0) + shift}px)` }}
      className={cn('absolute z-10 flex size-5.5 touch-none items-center justify-center shadow-lift outline-offset-2', item.shape === 'rounded' ? 'rounded-md' : 'rounded-full', disabled ? 'cursor-pointer' : drag ? 'cursor-grabbing' : 'cursor-grab transition-transform')}
    >
      <FloatingIcon item={item} size={12} />
    </button>
  );
}

/** Ready buttons and bars to begin with. */
function Ready({ kind }: { kind: 'items' | 'bars' }) {
  const editor = useEditor();
  const { device, setDevice } = useStudio();
  const count = useEditorState((state) => state.doc.floating[kind].length);
  const templates = editor.schema.floating_templates[kind].map((template) => ({ ...template, value: 'item' in template ? template.item : template.bar }));
  const max = editor.schema.floating.find(({ key }) => key === kind)?.max ?? 12;
  if (!templates.length || !editor.canEdit) return null;

  function add(label: string, value: Omit<FloatingItem, 'id'> | Omit<AnnouncementBar, 'id'>) {
    const { doc } = editor.state;
    // One that waits in the list, switched off, is used before a second one is made.
    const waiting = doc.floating[kind].findIndex((entry) => !entry.active && entry.name === value.name);
    const at = waiting < 0 ? doc.floating[kind].length : waiting;
    if (waiting < 0) editor.apply({ ...doc, floating: { ...doc.floating, [kind]: [...doc.floating[kind], { ...structuredClone(value), id: newId(kind === 'items' ? 'button' : 'bar') }] } }, { label: `Added “${label}”` });
    else editor.change('floating', `${kind}.${at}.active`, true, `Switched on “${label}”`);
    // Some are for phones or computers only: the preview goes to a device that has it.
    const seenOn = DEVICES.find(({ key }) => covers(value.rules.devices, key))?.key;
    if (seenOn && !covers(value.rules.devices, device)) setDevice(seenOn);
    editor.select('floating', `${kind}.${at}.${kind === 'items' ? 'label' : 'name'}`, false);
  }
  return (
    <div className="mb-4">
      <p className="mb-1.5 text-[13px] font-semibold text-ink-900">Add with one click</p>
      <ul className="flex flex-wrap gap-1.5">
        {templates.map(({ key, label, value }) => (
          <li key={key}>
            <button type="button" disabled={count >= max} onClick={() => add(label, value)} className="flex min-h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[13px] font-semibold text-ink-900 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50">
              {'kind' in value ? <FloatingIcon item={value} size={15} /> : <Megaphone size={15} aria-hidden />} {label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const STATES = { planned: ['Planned', 'blue'], over: ['Ended', 'amber'] } as const;
const OPENS: Record<Popup['trigger']['type'], (trigger: Popup['trigger']) => string> = {
  delay: ({ seconds }) => (seconds > 1 ? `Opens after ${seconds} seconds` : 'Opens right away'),
  scroll: ({ percent }) => `Opens after scrolling ${percent}%`,
  exit: () => 'Opens when somebody wants to leave',
  click: () => 'Opens from a button or link',
};

/** Popups with their switch; texts and pictures are changed in the design studio. */
function Popups() {
  const editor = useEditor();
  const { open } = useStudio();
  const doc = useEditorState((state) => state.doc);
  const target = useEditorState((state) => state.target);
  const { data: stats } = useAdminData<PopupStats>('/design/popup-stats');
  const { popups } = doc;
  const noteOf = ({ id, trigger }: Popup) => [OPENS[trigger.type](trigger), stats?.[id]?.views ? `seen ${number(stats[id].views)} times` : null].filter(Boolean).join(', ');
  return (
    <Block
      id="popups"
      Icon={Rocket}
      title="Popups"
      text="Offers, newsletter and news in a window of their own"
      className={WIDE}
      action={
        editor.canEdit && (
          <Button size="sm" variant="outline" icon={<Plus size={16} />} disabled={isFull('popups', popups.length)} onClick={() => open({ kind: 'new-popup' })}>
            New popup
          </Button>
        )
      }
    >
      <ItemList<Popup>
        label="Popups"
        items={popups}
        title={({ name }) => name}
        note={noteOf}
        thumb={({ background, accent }) => <span aria-hidden className="size-9 shrink-0 rounded-lg border-3 border-line" style={{ background: background.type === 'gradient' ? `linear-gradient(${background.angle}deg,${background.from ?? accent},${background.to ?? accent})` : (background.color ?? accent) }} />}
        open={popups.find(({ id }) => popupTarget(id) === target)?.id ?? null}
        onOpenChange={(id) => id && editor.select(popupTarget(id))}
        onChange={(next) => editor.apply({ ...editor.state.doc, popups: next }, { label: 'Popups' })}
        canSwitch
        canDuplicate={false}
        aside={(popup) => {
          const state = timing({ ...popup, hidden: !popup.active }, indianNow());
          if (state !== 'planned' && state !== 'over') return null;
          return (
            <TonePill tone={STATES[state][1]} className="px-2! py-0.5! text-xs!">
              {STATES[state][0]}
            </TonePill>
          );
        }}
        actions={(popup) => [
          { label: 'Edit', icon: <Pencil size={16} />, href: studioHref(doc, popupTarget(popup.id)) },
          { label: 'Duplicate', icon: <Copy size={16} />, disabled: isFull('popups', popups.length), onSelect: () => editor.copyPopup(popup.id) },
          { label: 'Save for reuse', icon: <Save size={16} />, onSelect: () => open({ kind: 'save-block', block: { kind: 'popup', name: popup.name, data: withoutId(popup) } }) },
        ]}
        empty={<p className="rounded-xl border-2 border-dashed border-brand-200 px-4 py-7 text-center text-[13px] text-ink-500">None yet. Welcome new visitors with a coupon, or collect e-mail addresses.</p>}
      />
    </Block>
  );
}
