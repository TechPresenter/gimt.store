'use client';

import { useState } from 'react';
import { MediaImage } from '@/components/ui/media-image';
import { Modal } from '@/components/ui/overlay';
import { cn } from '@/lib/cn';
import { inkOn } from '@/lib/design/color';
import type { NewSection, Popup, SavedBlock } from '@/types/design';
import { useControls } from './context';
import { Segmented } from './parts';
import { PICK_CARD, SavedBlocks, useBlocks } from './saved-blocks';

export interface PopupTemplatesProps {
  open: boolean;
  onClose: () => void;
  /** The new popup still needs an id. */
  onPick: (popup: Omit<Popup, 'id'>) => void;
}
type NewPopup = Omit<Popup, 'id'>;

/** Dialog with ready popups and those that were saved for reuse. */
export const PopupTemplates = ({ open, onClose, onPick }: PopupTemplatesProps) => (
  <Modal open={open} onClose={onClose} size="xl" title="New popup" description="Choose the closest one. Texts, colours, picture and timing can all be changed.">
    <Templates onPick={onPick} />
  </Modal>
);

const OPENS: Record<Popup['trigger']['type'], (trigger: Popup['trigger']) => string> = {
  delay: ({ seconds }) => (seconds > 1 ? `Opens after ${seconds} seconds` : 'Opens right away'),
  scroll: ({ percent }) => `Opens after scrolling ${percent}% of the page`,
  exit: () => 'Opens when the visitor wants to leave',
  click: () => 'Opens from a button or link',
};

function Templates({ onPick }: Pick<PopupTemplatesProps, 'onPick'>) {
  const { schema } = useControls();
  const [from, setFrom] = useState<'ready' | 'saved'>('ready');
  const saved = useBlocks('popup');
  const count = saved.blocks?.length ?? 0;
  return (
    <div className="min-h-[60dvh]">
      <Segmented label="Start from" value={from} onChange={setFrom} options={[{ value: 'ready', label: 'Ready popups' }, { value: 'saved', label: count ? `Saved by you (${count})` : 'Saved by you' }]} className="mb-4 max-w-sm" />
      {from === 'ready' ? (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {schema.popup.templates.map(({ key, label, popup }) => (
            <li key={key}>
              <button type="button" data-template={key} onClick={() => onPick(popup)} className={PICK_CARD}>
                <PopupThumb popup={popup} />
                <span className="block border-t border-line p-3">
                  <span className="block text-[13px] font-semibold text-ink-900 group-hover:text-brand-700">{label}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-ink-500">{OPENS[popup.trigger.type](popup.trigger)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <SavedBlocks {...saved} query="" onPick={({ data }: SavedBlock) => onPick(data as NewPopup)} how="Open a popup and choose “Save for reuse”. It then waits here." drawing={({ data }) => <PopupThumb popup={data as Exclude<typeof data, NewSection>} />} />
      )}
    </div>
  );
}

const PLACES: Record<Popup['position'], string> = {
  center: 'top-1/2 left-1/2 -translate-1/2', 'bottom-left': 'bottom-2 left-2', 'bottom-right': 'right-2 bottom-2', top: 'inset-x-0 top-0', bottom: 'inset-x-0 bottom-0',
};
const SIZES: Record<Popup['layout'], string> = { modal: 'w-[74%] rounded-md', 'slide-in': 'w-[56%] rounded-md', bar: 'w-full', fullscreen: 'inset-0 size-full' };

/** The popup in small, in its own colours and at its place on a page. */
function PopupThumb({ popup }: { popup: NewPopup }) {
  const { background: { type, color, from, to, angle, image: behind }, layout, position, image, image_side: side, accent } = popup;
  const isBar = layout === 'bar';
  const cover = side === 'background' && !isBar ? image : type === 'image' ? behind : null;
  const isBeside = !!image && !isBar && layout !== 'slide-in' && (side === 'left' || side === 'right');
  const css = type === 'gradient' ? `linear-gradient(${angle}deg,${from ?? '#ede9fe'},${to ?? '#ddd6fe'})` : (color ?? '#ffffff');
  return (
    <span aria-hidden className="relative block aspect-[16/10] w-full overflow-hidden bg-[#efedf8]">
      <span className="absolute inset-0 grid content-start gap-2 p-2.5 opacity-70">
        <span className="h-3 rounded bg-white" />
        <span className="h-9 rounded bg-brand-200" />
        <span className="grid grid-cols-4 gap-1.5">{[0, 1, 2, 3].map((i) => <span key={i} className="h-12 rounded bg-white" />)}</span>
      </span>
      {(layout === 'modal' || layout === 'fullscreen') && <span className="absolute inset-0 bg-ink-950/35" />}
      <span style={{ background: css, color: popup.text_color }} className={cn('absolute flex overflow-hidden shadow-pop', SIZES[layout], layout !== 'fullscreen' && PLACES[isBar && position !== 'bottom' ? 'top' : position], isBar ? 'items-center justify-center gap-2 px-2 py-1.5' : isBeside ? 'items-center' : 'flex-col', side === 'right' && 'flex-row-reverse')}>
        {cover && <MediaImage src={cover} alt="" fill sizes="160px" className="object-cover" />}
        {image && !isBar && side !== 'background' && <MediaImage src={image} alt="" width={160} height={120} className={cn('object-contain', isBeside ? 'h-full max-h-20 w-2/5 shrink-0 p-1' : cn('w-full pt-1', layout === 'slide-in' ? 'h-8' : 'h-11'))} />}
        <span className={cn('relative grid min-w-0 gap-1', !isBar && 'p-2', isBar && 'grid-cols-[1fr_auto] items-center')}>
          <span className={cn('text-[8px] leading-tight font-bold', isBar ? 'truncate' : 'line-clamp-3')}>{popup.title}</span>
          {popup.coupon_code && <span className="justify-self-start rounded-sm border border-dashed border-current px-1 text-[7px] font-bold">{popup.coupon_code}</span>}
          {popup.form !== 'none' && <span className="h-2.5 rounded-sm bg-white inset-ring inset-ring-ink-900/15" />}
          {(popup.cta || popup.form !== 'none') && <span style={{ backgroundColor: accent, color: inkOn(accent) }} className="max-w-full truncate justify-self-start rounded-sm px-1.5 py-px text-[7px] leading-3 font-semibold">{popup.cta?.label ?? popup.form_button}</span>}
        </span>
      </span>
    </span>
  );
}
