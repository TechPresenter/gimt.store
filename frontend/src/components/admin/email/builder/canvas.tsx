'use client';

import { ArrowDown, ArrowUp, Copy, GripVertical, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { locate, siblingsAt, type Place } from '@/lib/admin/email/design';
import type { BlockSchema, MailBlock, MailDesign } from '@/types/email';
import { forFrame } from './frame';

export type Dragged = { kind: 'new'; schema: BlockSchema } | { kind: 'move'; block: MailBlock; schema: BlockSchema };

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}
interface Layout {
  height: number;
  blocks: Record<string, Box>;
  /** By "id of the columns block" + "." + number. */
  columns: Record<string, Box>;
}
interface Target {
  place: Place;
  line: Omit<Box, 'height'>;
}

/** Drawn inside the frame of the mail, which does not know the colours of the panel. */
function editorCss(): string {
  const brand = getComputedStyle(document.documentElement).getPropertyValue('--color-brand-600').trim();
  return `body{cursor:default}a,[data-block]{cursor:pointer}[data-column]:empty{border:1.5px dashed color-mix(in srgb,${brand} 45%,#fff);border-radius:10px;box-sizing:border-box}[data-column]:empty::after{content:"Drop blocks here";display:block;padding:17px 6px;font-size:13px;line-height:20px;color:${brand};text-align:center}[data-empty]{opacity:.75}`;
}

function measure(doc: Document): Layout {
  const read = (selector: string, name: string) =>
    Object.fromEntries(
      [...doc.querySelectorAll<HTMLElement>(selector)].map((el) => {
        const { top, left, width, height } = el.getBoundingClientRect();
        return [el.dataset[name] ?? '', { top, left, width, height }];
      }),
    );
  return { height: Math.ceil(doc.body.getBoundingClientRect().height), blocks: read('[data-block]', 'block'), columns: read('[data-column]', 'column') };
}

/** The innermost block under the mouse. Nodes of a frame are no instances of this page's classes. */
const idAt = ({ target }: Event) => (target && 'closest' in target ? ((target as Element).closest<HTMLElement>('[data-block]')?.dataset.block ?? null) : null);

const contains = (box: Box, x: number, y: number) => x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;

/** Where a block lands when it is dropped at this point. */
function targetAt(design: MailDesign, layout: Layout, dragged: Dragged, x: number, y: number): Target | null {
  const movingId = dragged.kind === 'move' ? dragged.block.id : null;
  const column = dragged.schema.nested ? Object.entries(layout.columns).find(([key, box]) => contains(box, x, y) && !key.startsWith(`${movingId}.`)) : undefined;
  const list: Place = column ? { parent: column[0].slice(0, column[0].lastIndexOf('.')), column: Number(column[0].slice(column[0].lastIndexOf('.') + 1)), index: 0 } : { parent: null, column: 0, index: 0 };
  const boxes = siblingsAt(design, list).flatMap((block) => layout.blocks[block.id] ?? []);
  const index = boxes.filter((box) => box.top + box.height / 2 < y).length;
  const before = boxes[index - 1];
  const next = boxes[index];
  const frame = column?.[1] ?? boxes[0];
  if (!frame) return { place: { ...list, index: 0 }, line: { top: 24, left: 24, width: 300 } };
  return { place: { ...list, index }, line: { top: before && next ? (before.top + before.height + next.top) / 2 : before ? before.top + before.height : (next ?? frame).top, left: frame.left, width: frame.width } };
}

interface CanvasProps {
  html: string;
  design: MailDesign;
  width: number;
  dark: boolean;
  schemas: BlockSchema[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Double click: straight to the first field. */
  onOpen: () => void;
  dragged: Dragged | null;
  onDrag: (dragged: Dragged | null) => void;
  onDrop: (dragged: Dragged, place: Place) => void;
  onMove: (id: string, by: -1 | 1) => void;
  onCopy: (id: string) => void;
  onRemove: (id: string) => void;
  /** Shortcuts pressed while the mail has the focus. */
  onKeyDown: (e: KeyboardEvent) => void;
  readOnly: boolean;
}

/**
 * The mail as the server rendered it, with everything that makes it editable drawn on top. The frame runs no scripts; this
 * page reads the positions of the blocks from the marks the server wrote into the HTML.
 */
export function MailCanvas({ html, design, width, dark, schemas, selected, onSelect, onOpen, dragged, onDrag, onDrop, onMove, onCopy, onRemove, onKeyDown, readOnly }: CanvasProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const outer = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout>({ height: 600, blocks: {}, columns: {} });
  const [hovered, setHovered] = useState<string | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [scale, setScale] = useState(1);
  const [isReady, setReady] = useState(false);

  const update = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (doc?.body) setLayout(measure(doc));
  }, []);

  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setScale(Math.min(1, el.clientWidth / width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [width]);

  // The document stays the same and only its content is replaced, so nothing flickers and the listeners below stay.
  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!isReady || !doc) return;
    const next = new DOMParser().parseFromString(forFrame(html, dark, editorCss()), 'text/html');
    if (doc.head.innerHTML !== next.head.innerHTML) doc.head.replaceWith(doc.importNode(next.head, true));
    doc.body.replaceWith(doc.importNode(next.body, true));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(doc.body);
    return () => observer.disconnect();
  }, [html, dark, isReady, update]);

  const handleClick = useEffectEvent((e: MouseEvent) => {
    e.preventDefault();
    onSelect(idAt(e));
    if (e.detail === 2) onOpen();
  });
  const handleKey = useEffectEvent(onKeyDown);

  useEffect(() => {
    const doc = frame.current?.contentDocument;
    if (!isReady || !doc) return;
    const stop = new AbortController();
    const on = { signal: stop.signal };
    doc.addEventListener('click', (e) => handleClick(e), on);
    doc.addEventListener('mouseover', (e) => setHovered(idAt(e)), on);
    doc.addEventListener('mouseleave', () => setHovered(null), on);
    doc.addEventListener('keydown', (e) => handleKey(e), on);
    return () => stop.abort();
  }, [isReady]);

  // A block chosen in the list on the left, or a new one, comes into view.
  const isShown = !!selected && !!layout.blocks[selected];
  useEffect(() => {
    if (isShown) root.current?.querySelector('[data-selection]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [selected, isShown]);

  const schemaOf = (id: string | null) => {
    const block = locate(design, id)?.block;
    return block && schemas.find((schema) => schema.key === block.type);
  };
  const styleOf = ({ top, left, width, height }: Box) => ({ top, left, width, height });
  const selectedBox = selected ? layout.blocks[selected] : undefined;
  const hoveredBox = hovered && hovered !== selected ? layout.blocks[hovered] : undefined;

  function onDragOver(e: DragEvent) {
    const box = root.current?.getBoundingClientRect();
    if (!dragged || !box) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = dragged.kind === 'new' ? 'copy' : 'move';
    setTarget(targetAt(design, layout, dragged, (e.clientX - box.left) / scale, (e.clientY - box.top) / scale));
  }

  return (
    <div ref={outer} className="relative mx-auto" style={{ maxWidth: width, height: layout.height * scale }}>
      <div ref={root} className="absolute top-0 left-0 origin-top-left" style={{ width, height: layout.height, transform: scale < 1 ? `scale(${scale})` : undefined }}>
        <iframe ref={frame} title="Preview of the mail" sandbox="allow-same-origin" srcDoc="<!DOCTYPE html><html><head></head><body></body></html>" onLoad={() => setReady(true)} style={{ height: layout.height }} className="block w-full border-0" />
        {!dragged && hoveredBox && (
          <div style={styleOf(hoveredBox)} className="pointer-events-none absolute rounded-sm outline-2 -outline-offset-1 outline-brand-400 outline-dashed">
            <span className="absolute -top-0.5 left-0 -translate-y-full rounded bg-brand-500 px-1.5 text-xs leading-5 font-semibold whitespace-nowrap text-on-brand">{schemaOf(hovered)?.label}</span>
          </div>
        )}
        {!dragged && selected && selectedBox && (
          <Selection
            box={selectedBox}
            canvasWidth={width}
            schema={schemaOf(selected)}
            isFirst={locate(design, selected)?.place.index === 0}
            readOnly={readOnly}
            onDragStart={(e) => {
              const found = locate(design, selected);
              const schema = schemaOf(selected);
              if (!found || !schema) return;
              e.dataTransfer.setData('text/plain', schema.label);
              e.dataTransfer.effectAllowed = 'move';
              // Chrome gives up a drag when the page changes in the same moment.
              setTimeout(() => onDrag({ kind: 'move', block: found.block, schema }));
            }}
            onDragEnd={() => onDrag(null)}
            onMove={(by) => onMove(selected, by)}
            onCopy={() => onCopy(selected)}
            onRemove={() => onRemove(selected)}
          />
        )}
        {dragged && (
          <div
            className="absolute inset-0 z-10"
            onDragOver={onDragOver}
            onDragLeave={() => setTarget(null)}
            onDrop={(e) => {
              e.preventDefault();
              if (target) onDrop(dragged, target.place);
              setTarget(null);
              onDrag(null);
            }}
          >
            {target && (
              <div style={target.line} className="pointer-events-none absolute -mt-0.5 h-1 rounded-full bg-brand-600">
                <span className="absolute top-1/2 left-1/2 -translate-1/2 rounded-full bg-brand-600 px-2.5 text-xs leading-6 font-semibold whitespace-nowrap text-on-brand shadow-card">{dragged.schema.label} here</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface SelectionProps {
  box: Box;
  canvasWidth: number;
  schema: BlockSchema | undefined;
  isFirst: boolean;
  readOnly: boolean;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
  onMove: (by: -1 | 1) => void;
  onCopy: () => void;
  onRemove: () => void;
}

function Selection({ box, canvasWidth, schema, isFirst, readOnly, onDragStart, onDragEnd, onMove, onCopy, onRemove }: SelectionProps) {
  if (!schema) return null;
  const tool = (label: string, icon: ReactNode, action: () => void, disabled?: boolean) => (
    <button type="button" title={label} aria-label={`${label}: ${schema.label}`} disabled={disabled} onClick={action} className="flex size-7 items-center justify-center rounded-md hover:bg-on-brand/20 disabled:opacity-40">
      {icon}
    </button>
  );
  // Above the block; inside it when it is the first thing of the mail.
  const isInside = box.top < 40;
  return (
    <div data-selection style={{ top: box.top, left: box.left, width: box.width, height: box.height }} className="pointer-events-none absolute scroll-my-24 rounded-sm outline-2 -outline-offset-1 outline-brand-600">
      <div style={box.left > canvasWidth / 2 ? { right: 0 } : { left: 0 }} className={cn('pointer-events-auto absolute flex items-center gap-0.5 rounded-lg bg-brand-600 p-0.5 text-on-brand shadow-lift', isInside ? 'top-1.5 mx-1.5' : '-top-1 -translate-y-full')}>
        {readOnly ? (
          <span className="px-2 text-xs leading-6 font-semibold whitespace-nowrap">{schema.label}</span>
        ) : (
          <>
            <span draggable onDragStart={onDragStart} onDragEnd={onDragEnd} title="Drag to move" className="flex h-7 cursor-grab items-center gap-1 rounded-md pr-2 pl-1 text-xs font-semibold whitespace-nowrap hover:bg-on-brand/20 active:cursor-grabbing">
              <GripVertical size={15} aria-hidden /> {schema.label}
            </span>
            {tool('Move up', <ArrowUp size={15} />, () => onMove(-1), isFirst)}
            {tool('Move down', <ArrowDown size={15} />, () => onMove(1))}
            {!schema.locked && tool('Duplicate', <Copy size={15} />, onCopy)}
            {!schema.locked && tool('Delete', <Trash2 size={15} />, onRemove)}
          </>
        )}
      </div>
    </div>
  );
}
