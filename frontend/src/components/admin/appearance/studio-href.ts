import type { DesignDoc } from '@/types/design';
import { pageWith, targetId, type Target } from '@/lib/admin/design/document';

/** Address in the design studio for a section, popup or page. */
export function studioHref(doc: DesignDoc, target: Target): string {
  const page = target.startsWith('section:') ? pageWith(doc, targetId(target)) : target.startsWith('page:') ? target : target === 'offers' ? 'offers' : null;
  return `/admin/design?${new URLSearchParams({ ...(page && { page }), edit: target })}`;
}
