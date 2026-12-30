'use client';

import { Play } from 'lucide-react';
import { useState } from 'react';
import { MediaImage } from '@/components/ui/media-image';

/** Address of the player and of a preview picture, or null for other sites. */
function videoOf(address: string): { player: string; picture: string | null } | null {
  const youtube = /(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})/.exec(address)?.[1];
  if (youtube) return { player: `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1&rel=0`, picture: `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg` };
  const vimeo = /vimeo\.com\/(?:video\/)?(\d+)/.exec(address)?.[1];
  return vimeo ? { player: `https://player.vimeo.com/video/${vimeo}?autoplay=1&dnt=1`, picture: null } : null;
}

/** Shows a picture with a play button; the player of YouTube or Vimeo is loaded only after a click. */
export function Video({ url, poster, title }: { url: string; poster: string | null; title: string }) {
  const [playing, setPlaying] = useState(false);
  const video = videoOf(url);
  const picture = poster ?? video?.picture;
  return (
    <div className="relative mx-auto aspect-video w-full max-w-4xl overflow-hidden rounded-2xl bg-hero shadow-lift">
      {playing && video ? (
        <iframe src={video.player} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="absolute inset-0 size-full" />
      ) : (
        <button type="button" disabled={!video} onClick={() => setPlaying(true)} aria-label={`Play video: ${title}`} className="group absolute inset-0 focus-visible:-outline-offset-4">
          {picture && <MediaImage src={picture} alt="" fill sizes="(min-width: 928px) 896px, 100vw" className="object-cover transition duration-500 group-hover:scale-[1.02]" />}
          <span aria-hidden className="absolute inset-0 bg-black/20 transition-colors group-hover:bg-black/30" />
          <span aria-hidden className="absolute inset-0 m-auto flex size-18 items-center justify-center rounded-full bg-white text-brand-700 shadow-pop transition-transform duration-200 group-hover:scale-110">
            <Play size={30} fill="currentColor" className="ml-1" />
          </span>
        </button>
      )}
    </div>
  );
}
