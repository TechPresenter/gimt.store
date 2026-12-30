import { absoluteUrl } from './env';
import { IMAGE_WIDTHS } from './media-widths';

export const PLACEHOLDER = '/images/brand/placeholder.svg';

const isDirect = (path: string) => /^(\/images\/|https?:|data:|blob:)/.test(path);
export const isMediaPath = (path: string | null | undefined): path is string => !!path && !isDirect(path);

/** "/images/…" passes through; anything else is a media path, resized by PHP to the nearest larger width. */
export function mediaUrl(path: string | null | undefined, width?: number): string {
  if (!path) return PLACEHOLDER;
  if (isDirect(path)) return path;
  const clean = path.replace(/^\/?(media\/)?/, '');
  if (!width || clean.endsWith('.svg')) return `/media/${clean}`;
  return `/media/w${IMAGE_WIDTHS.find((w) => w >= width) ?? IMAGE_WIDTHS.at(-1)}/${clean}`;
}

/** For next/image: media paths are resized by PHP. */
export const mediaLoader = ({ src, width }: { src: string; width: number }) => mediaUrl(src, width);

export const absoluteMediaUrl = (path: string, width?: number) => absoluteUrl(mediaUrl(path, width));
