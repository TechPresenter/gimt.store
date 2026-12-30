'use client';

import { useT } from '@/lib/i18n';

/** "© 2026 GIMT.Store – A Unit of … All Rights Reserved." with the name in bold. */
export function Copyright({ text, legal, name }: { text: string; legal: string; name: string }) {
  const t = useT();
  const [before, ...after] = t.text(text).split(name);
  // Without a legal line in the settings its full stop is left over.
  const rest = t.text(legal).replace(/^[\s.]+/, '');
  return (
    <>
      <span data-field="copyright">
        {before}
        {after.length > 0 && <strong className="font-semibold text-(--ft)">{name}</strong>}
        {after.join(name)}
      </span>
      {rest && (
        <>
          {' – '}
          <span data-field="legal">{rest}</span>
        </>
      )}
    </>
  );
}
