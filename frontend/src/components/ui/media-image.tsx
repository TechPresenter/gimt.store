'use client';

import Image, { type ImageProps } from 'next/image';
import { useState } from 'react';
import { isMediaPath, mediaLoader, PLACEHOLDER } from '@/lib/media';

type Props = Omit<ImageProps, 'src' | 'loader'> & { src: string | null | undefined };

/**
 * next/image for API paths: media paths are resized by the PHP media service. "/images/…" are small already and go out as they are.
 * Give `width`+`height`, or `fill` with `sizes`. Missing or broken pictures become the placeholder.
 */
export function MediaImage({ src, alt, ...props }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const path = src && failed !== src ? src : PLACEHOLDER;
  return (
    <Image
      {...props}
      src={path}
      alt={alt}
      loader={isMediaPath(path) ? mediaLoader : undefined}
      unoptimized={props.unoptimized ?? !isMediaPath(path)}
      onError={() => setFailed(path)}
    />
  );
}
