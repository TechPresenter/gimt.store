import { NextResponse, type NextRequest } from 'next/server';
import { SITE_URL } from '@/lib/env';
import { checkPass, endOfPass, LOOK_COOKIE } from '@/lib/shop-pass';

/** Lets a member of staff look at the closed shop in this browser. Takes a pass from POST /admin/shop-pass {look: true}. */
export async function POST(request: NextRequest) {
  const { pass } = ((await request.json().catch(() => null)) ?? {}) as { pass?: unknown };
  const status = await checkPass(pass);
  if (status !== 200 || typeof pass !== 'string') return NextResponse.json({ ok: false }, { status: status === 200 ? 403 : status });
  const response = NextResponse.json({ ok: true });
  response.cookies.set(LOOK_COOKIE, pass, { httpOnly: true, sameSite: 'lax', secure: SITE_URL.startsWith('https://'), path: '/', expires: endOfPass(pass) });
  return response;
}
