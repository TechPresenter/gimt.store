import type { Background } from '@/types/design';
import { MediaImage } from './media-image';

interface BackdropProps {
  background: Background;
  sizes?: string;
  /** Only for the largest picture above the fold. */
  preload?: boolean;
}

/** The picture of a background with its colour layer, behind its parent, which has to be `relative isolate`. Colours come from paint(). */
export function Backdrop({ background: { type, image, overlay, overlay_opacity }, sizes = '100vw', preload }: BackdropProps) {
  if (type !== 'image' || !image) return null;
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden rounded-[inherit]">
      <MediaImage src={image} alt="" fill sizes={sizes} preload={preload} className="object-cover" />
      {overlay_opacity > 0 && <div className="absolute inset-0" style={{ background: overlay ?? '#000000', opacity: overlay_opacity / 100 }} />}
    </div>
  );
}
