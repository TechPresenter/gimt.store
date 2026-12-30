import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { forgetShop } from '@/lib/shop-door';
import { checkPass } from '@/lib/shop-pass';

const TAGS = ['site', 'home', 'content', 'seo', 'sitemap', 'blog', 'admin-look'];

/**
 * Shows a published design, or another change from the admin panel, to visitors at once. The staff cookie stays with the API
 * (Path=/api/v1/admin), so the browser brings a pass from POST /admin/shop-pass instead.
 */
export async function POST(request: NextRequest) {
  const { pass } = ((await request.json().catch(() => null)) ?? {}) as { pass?: unknown };
  const status = await checkPass(pass);
  if (status !== 200) return NextResponse.json({ ok: false }, { status });
  forgetShop();
  for (const tag of TAGS) revalidateTag(tag, { expire: 0 });
  revalidatePath('/', 'layout');
  return NextResponse.json({ ok: true });
}
