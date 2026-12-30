import { GalleryGrid } from './gallery';
import { Title, type SectionProps } from './parts';

export function GallerySection({ settings, align, lead }: SectionProps<'gallery'>) {
  const { images, columns, ratio } = settings;
  if (!images.length) return null;
  return (
    <>
      <Title heading={settings} align={align ?? 'center'} lead={lead} className="mb-5" />
      <GalleryGrid images={images} columns={columns} ratio={ratio} />
    </>
  );
}
