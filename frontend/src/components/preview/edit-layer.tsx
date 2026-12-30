'use client';

import { ArrowDown, ArrowUp, Copy, EyeOff, Plus, Trash2, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { DesignDoc, EditTarget, FromPreview, PreviewPage } from '@/types/design';
import { cn } from '@/lib/cn';
import { routes } from '@/lib/urls';
import { rawText, sectionsOf } from './document';
import { dragFloat } from './drag-floats';
import { editText } from './edit-text';
import { PART_NAMES, SECTION_NAMES } from './names';

export interface Selection {
  target: EditTarget | null;
  scroll: boolean;
}

interface EditLayerProps {
  doc: DesignDoc;
  page: PreviewPage;
  selection: Selection;
  /** The page behaves as for a visitor. */
  interactive: boolean;
  onMessage: (message: FromPreview) => void;
}

const partsOf = (target: EditTarget) => [...document.querySelectorAll<HTMLElement>(`[data-edit="${CSS.escape(target)}"]`)];
/** All floating parts are settings of one part of the document; only their outlines differ. */
const partOf = (target: EditTarget): EditTarget => (target.startsWith('floating:') ? 'floating' : target);
const targetAt = (node: EventTarget | null) => (node instanceof Element ? node.closest<HTMLElement>('[data-edit]') : null);

/** Rectangle around all parts with this target: the header, for example, is two bars. */
function boxOf(target: EditTarget): DOMRect | null {
  const boxes = partsOf(target).map((part) => part.getBoundingClientRect()).filter(({ width, height }) => width > 0 && height > 0);
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  return new DOMRect(left, top, Math.max(...boxes.map((box) => box.right)) - left, Math.max(...boxes.map((box) => box.bottom)) - top);
}

/** Arrows and dots of sliders, tabs and questions keep working, so that every part of a section can be reached. */
function isViewControl(node: Element): boolean {
  const control = node.closest('button, summary');
  if (!control) return false;
  return control.matches('summary, [role="tab"]') || (!!control.closest('[aria-roledescription="carousel"]') && !control.closest('[aria-roledescription="slide"]'));
}

/** Outlines, names and buttons on top of the page, and everything that turns a visitor's click into an editor's. */
export function EditLayer({ doc, page, selection, interactive, onMessage }: EditLayerProps) {
  const [hovered, setHovered] = useState<EditTarget | null>(null);
  const latest = useRef({ doc, onMessage });
  useEffect(() => {
    latest.current = { doc, onMessage };
  });
  useVisitorLinks(interactive);
  useScrollTo(selection);

  useEffect(() => {
    if (interactive) return;
    let stopEditing: (() => void) | null = null;
    const isOwn = (node: EventTarget | null) => node instanceof Element && !!node.closest('[data-studio], [contenteditable]');

    function onPointerMove({ target }: PointerEvent) {
      if (isOwn(target)) return;
      setHovered(targetAt(target)?.dataset.edit ?? null);
    }
    const onPointerLeave = () => setHovered(null);
    function onPointerDown(event: PointerEvent) {
      const { doc: current, onMessage: send } = latest.current;
      dragFloat(event, (id) => current.floating.items.find((item) => item.id === id)?.place, send);
    }
    function onMouseDown(event: MouseEvent) {
      if (isOwn(event.target) || (event.target instanceof Element && isViewControl(event.target))) return;
      event.preventDefault();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.focus();
    }
    function onClick(event: MouseEvent) {
      const node = event.target;
      if (!(node instanceof Element) || isOwn(node)) return;
      if (!isViewControl(node)) block(event);
      const part = targetAt(node);
      if (!part?.dataset.edit) return;
      const field = node.closest<HTMLElement>('[data-field]');
      latest.current.onMessage({ type: 'design:select', target: partOf(part.dataset.edit), field: field && part.contains(field) ? (field.dataset.field ?? null) : null });
    }
    function onDoubleClick(event: MouseEvent) {
      const node = event.target;
      if (!(node instanceof Element) || isOwn(node)) return;
      block(event);
      const found = targetAt(node)?.dataset.edit;
      const target = found && partOf(found);
      const element = node.closest<HTMLElement>('[data-field]');
      const field = element?.dataset.field;
      const raw = target && field ? rawText(latest.current.doc, target, field) : null;
      if (!target || !element || !field || raw === null) return;
      stopEditing = editText(element, raw, (value) => {
        stopEditing = null;
        if (value !== null) latest.current.onMessage({ type: 'design:text', target, field, value });
      });
    }
    const capture = { capture: true };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, capture);
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('mousedown', onMouseDown, capture);
    window.addEventListener('click', onClick, capture);
    window.addEventListener('auxclick', block, capture);
    window.addEventListener('dblclick', onDoubleClick, capture);
    window.addEventListener('submit', block, capture);
    window.addEventListener('dragstart', block, capture);
    return () => {
      stopEditing?.();
      setHovered(null);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown, capture);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('mousedown', onMouseDown, capture);
      window.removeEventListener('click', onClick, capture);
      window.removeEventListener('auxclick', block, capture);
      window.removeEventListener('dblclick', onDoubleClick, capture);
      window.removeEventListener('submit', block, capture);
      window.removeEventListener('dragstart', block, capture);
    };
  }, [interactive]);

  if (interactive) return null;
  const sections = sectionsOf(doc, page);
  const nameOf = (target: EditTarget) => {
    const id = target.slice(target.indexOf(':') + 1);
    if (target.startsWith('popup:')) return doc.popups.find((popup) => popup.id === id)?.name ?? 'Popup';
    if (target.startsWith('floating:') && !PART_NAMES[target]) return [...doc.floating.items, ...doc.floating.bars].find((item) => item.id === id)?.name || 'Floating button';
    const section = sections.find((item) => item.id === id);
    return section ? (section.name ?? SECTION_NAMES[section.type]) : (PART_NAMES[target] ?? 'Section');
  };
  const { target } = selection;
  const at = target?.startsWith('section:') ? sections.findIndex(({ id }) => `section:${id}` === target) : -1;
  const act = (action: Extract<FromPreview, { type: 'design:action' }>['action']) => () => target && onMessage({ type: 'design:action', target, action });
  return (
    <div data-studio style={{ fontFamily: "'Noto Sans', sans-serif" }}>
      {hovered && hovered !== target && <Outline key={hovered} target={hovered} label={nameOf(hovered)} />}
      {target && (
        <Outline
          key={target}
          target={target}
          label={nameOf(target)}
          selected
          tools={
            at >= 0 && (
              <span className="pointer-events-auto flex rounded-b-lg bg-[#4c1d95] px-1 shadow-lg">
                <Action label="Move up" Icon={ArrowUp} onClick={act('up')} disabled={at === 0} />
                <Action label="Move down" Icon={ArrowDown} onClick={act('down')} disabled={at === sections.length - 1} />
                <Action label="Make a copy" Icon={Copy} onClick={act('duplicate')} />
                <Action label="Hide" Icon={EyeOff} onClick={act('hide')} />
                <Action label="Delete" Icon={Trash2} onClick={act('delete')} />
              </span>
            )
          }
        >
          {at >= 0 && (
            <button
              type="button"
              onClick={act('insert-after')}
              className="pointer-events-auto absolute bottom-0 left-1/2 flex h-7 -translate-x-1/2 translate-y-1/2 items-center gap-1 rounded-full bg-[#4c1d95] pr-3 pl-2 text-xs font-semibold whitespace-nowrap text-white shadow-lg hover:bg-[#6d28d9]"
            >
              <Plus size={15} aria-hidden /> Add section
            </button>
          )}
        </Outline>
      )}
    </div>
  );
}

function block(event: Event) {
  event.preventDefault();
  event.stopPropagation();
}

const Action = ({ label, Icon, ...props }: { label: string; Icon: LucideIcon; onClick: () => void; disabled?: boolean }) => (
  <button type="button" title={label} aria-label={label} {...props} className="flex size-7 items-center justify-center rounded text-white hover:bg-white/20 disabled:opacity-35">
    <Icon size={15} />
  </button>
);

const LABEL_PX = 28;

/** Follows its part of the page on every frame, whatever moves it. */
function Outline({ target, label, selected, tools, children }: { target: EditTarget; label: string; selected?: boolean; tools?: ReactNode; children?: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let request = 0;
    let last = '';
    function place() {
      const box = boxOf(target);
      const next = box ? [box.left, box.top, box.width, box.height].map(Math.round).join() : 'none';
      if (next !== last && frame.current) {
        last = next;
        const { style } = frame.current;
        style.display = box ? 'block' : 'none';
        if (box) {
          style.transform = `translate(${Math.round(box.left)}px,${Math.round(box.top)}px)`;
          style.width = `${Math.round(box.width)}px`;
          style.height = `${Math.round(box.height)}px`;
          // The label stays on screen while a tall part is scrolled.
          style.setProperty('--label', `${Math.round(Math.min(Math.max(0, -box.top), Math.max(0, box.height - LABEL_PX)))}px`);
        }
      }
      request = requestAnimationFrame(place);
    }
    place();
    return () => cancelAnimationFrame(request);
  }, [target]);

  return (
    <div ref={frame} className="pointer-events-none fixed top-0 left-0 z-[1000]" style={{ display: 'none' }}>
      <div className={cn('absolute inset-0 rounded-[3px]', selected ? 'border-2 border-[#6d28d9] shadow-[0_0_0_1px_rgb(255_255_255/0.8)]' : 'border-2 border-dashed border-[#7c3aed]')} />
      <div className="absolute inset-x-0 flex items-start justify-between" style={{ top: 'var(--label)' } as CSSProperties}>
        <span className={cn('max-w-[60%] truncate rounded-br-lg px-2.5 text-xs leading-7 font-semibold text-white', selected ? 'bg-[#4c1d95]' : 'bg-[#7c3aed]')}>{label}</span>
        {tools}
      </div>
      {children}
    </div>
  );
}

/** While the page is tried out, links and the search open in a new tab: the preview itself stays where it is. */
function useVisitorLinks(interactive: boolean) {
  useEffect(() => {
    if (!interactive) return;
    function onClick(event: MouseEvent) {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || link.getAttribute('href')?.startsWith('#')) return;
      block(event);
      window.open(link.href, '_blank', 'noopener');
    }
    function onSubmit(event: SubmitEvent) {
      const search = event.target instanceof HTMLFormElement ? event.target.querySelector<HTMLInputElement>('input[type="search"], [role="combobox"]') : null;
      if (!search) return;
      block(event);
      if (search.value.trim()) window.open(routes.search(search.value), '_blank', 'noopener');
    }
    window.addEventListener('click', onClick, { capture: true });
    window.addEventListener('submit', onSubmit, { capture: true });
    return () => {
      window.removeEventListener('click', onClick, { capture: true });
      window.removeEventListener('submit', onSubmit, { capture: true });
    };
  }, [interactive]);
}

const TRIES = 30;

/** Brings the selected part into view; a part that was just added may need a moment to appear. */
function useScrollTo({ target, scroll }: Selection) {
  useEffect(() => {
    if (!target || !scroll) return;
    let tries = 0;
    let request = 0;
    function go() {
      const box = target && boxOf(target);
      if (!box) {
        if (tries++ < TRIES) request = requestAnimationFrame(go);
        return;
      }
      const header = document.querySelector('header')?.getBoundingClientRect().height ?? 0;
      const room = window.innerHeight - header;
      const top = box.top + window.scrollY - header - Math.max(24, (room - box.height) / 2);
      const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: target === 'footer' ? document.body.scrollHeight : top, behavior: isCalm ? 'auto' : 'smooth' });
    }
    go();
    return () => cancelAnimationFrame(request);
  }, [target, scroll]);
}
