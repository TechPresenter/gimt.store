import { Title, type SectionProps } from './parts';
import { Video } from './video';

export function VideoSection({ settings, align, lead }: SectionProps<'video'>) {
  const { title, url, poster } = settings;
  if (!url) return null;
  return (
    <>
      <Title heading={settings} align={align ?? 'center'} lead={lead} className="mb-5" />
      <Video key={url} url={url} poster={poster} title={title || 'Video'} />
    </>
  );
}
