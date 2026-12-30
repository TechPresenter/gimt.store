import { sitemapFile } from '@/lib/sitemap';
import { xmlResponse } from '@/lib/xml';

export async function GET(_request: Request, { params }: RouteContext<'/sitemaps/[name]'>) {
  const { name } = await params;
  return xmlResponse(() => sitemapFile(name));
}
