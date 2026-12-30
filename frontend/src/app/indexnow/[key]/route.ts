import { getSite } from '@/lib/site';

/** Served at /{key}.txt (rewrite in next.config.ts), which is how IndexNow proves the site owns the key. */
export async function GET(_request: Request, { params }: RouteContext<'/indexnow/[key]'>) {
  const { indexnow_key: key } = (await getSite()).settings;
  return key && (await params).key === key ? new Response(key, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }) : new Response('Not found', { status: 404 });
}
