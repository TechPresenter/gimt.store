'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { CopyButton } from '@/components/ui/copy-button';
import { saveBlob } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useUnsavedWarning } from '@/lib/admin/use-unsaved-warning';
import { dateTime } from '@/lib/format';

/** Shown once, right after they were made. Leaving the page asks first until the box is ticked. */
export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { user } = useAdmin();
  const [saved, setSaved] = useState(false);
  useUnsavedWarning(!saved);
  const list = codes.join('\n');

  function download() {
    const text = `GIMT.Store admin panel: recovery codes of ${user.email}\nMade on ${dateTime(new Date())}. Each code works once.\n\n${list}\n`;
    saveBlob(new Blob([text.replaceAll('\n', '\r\n')], { type: 'text/plain' }), 'gimt-store-recovery-codes.txt');
  }

  return (
    <div className="grid gap-4">
      <p>
        Without your phone you can sign in with one of these codes. Each works once, and <b className="text-ink-950">they are not shown again</b>.
      </p>
      <ul aria-label="Recovery codes" className="grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl border border-line bg-soft px-5 py-4 text-center font-mono text-[15px] text-ink-950">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" icon={<Download size={16} />} onClick={download}>
          Download
        </Button>
        <CopyButton text={list} label="Copy" className="min-h-9! px-3!" />
      </div>
      <Checkbox label="I have saved them" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
      <Button className="justify-self-start" disabled={!saved} onClick={onDone}>
        Done
      </Button>
    </div>
  );
}
