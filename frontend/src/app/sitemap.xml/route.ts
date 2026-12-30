import { sitemapIndex } from '@/lib/sitemap';
import { xmlResponse } from '@/lib/xml';

export const dynamic = 'force-dynamic';

export const GET = () => xmlResponse(sitemapIndex);
