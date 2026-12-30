import { NextResponse, type NextRequest } from 'next/server';
import { contentPolicy } from '@/lib/csp';
import { knownShop, mayLook } from '@/lib/shop-door';
import { LOOK_COOKIE } from '@/lib/shop-pass';
import { isOnPath } from '@/lib/show-rules';

const CLOSED = '/shop-closed';
/** Open even while the shop is closed: people come back here from a payment or from a mail. */
const ALWAYS_OPEN = ['/checkout/result', '/unsubscribe'];

/** Before every page of the shop: the notice while it is closed, and room in the security policy for custom scripts. */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const { isClosed, scripts } = await knownShop();
  if (pathname === CLOSED && !isClosed) return NextResponse.redirect(new URL('/', request.url));
  if (isClosed && !ALWAYS_OPEN.includes(pathname) && !(await mayLook(request.cookies.get(LOOK_COOKIE)?.value))) {
    return NextResponse.rewrite(new URL(CLOSED, request.url), { status: 503, headers: { 'Retry-After': '600', 'Cache-Control': 'no-store' } });
  }
  const response = NextResponse.next();
  const hosts = scripts.flatMap((script) => (isOnPath(script, pathname) ? script.hosts : []));
  if (hosts.length > 0) response.headers.set('Content-Security-Policy', contentPolicy("'none'", [...new Set(hosts)]));
  return response;
}

/** Pages of the shop: not the panel, the API, files, or what crawlers read. */
export const config = { matcher: ['/((?!api/|media/|feeds/|images/|fonts/|_next/|admin|studio-preview|indexnow|.*\\.[a-z0-9]+$).*)'] };
