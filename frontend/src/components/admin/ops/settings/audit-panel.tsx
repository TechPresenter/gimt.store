'use client';

import { ArrowRight } from 'lucide-react';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { Button } from '@/components/ui/button';
import { dateTime } from '@/lib/format';
import type { AuditDetail } from '@/types/security';
import { Facts } from '../shared';
import { actionName, areaName, areaOf, hrefOf, inWords } from './audit-names';

export function AuditPanel({ entry, open, onClose }: { entry: AuditDetail; open: boolean; onClose: () => void }) {
  const href = hrefOf(entry);
  return (
    <SlideOver
      open={open}
      onClose={onClose}
      title={inWords(entry)}
      footer={
        href && (
          <Button variant="outline" href={href} iconRight={<ArrowRight size={15} aria-hidden />}>
            Open the record
          </Button>
        )
      }
    >
      <Facts
        rows={[
          ['When', dateTime(entry.created_at)],
          ['Who', entry.user ?? 'System'],
          ['Address', entry.ip && <span className="break-all">{entry.ip}</span>],
          ['Area', areaName(areaOf(entry.action))],
          ['Action', actionName(entry.action)],
        ]}
      />
      <Changes {...entry} />
    </SlideOver>
  );
}

function Changes({ action, changes }: Pick<AuditDetail, 'action' | 'changes'>) {
  if (!changes.length) return <p className="mt-5 rounded-xl bg-soft px-4 py-3 text-sm text-ink-600">No single values were written down for this entry.</p>;
  // Something new has no value before, something deleted none after.
  const sides = (
    [
      ['from', 'Before', '.create'],
      ['to', 'After', '.delete'],
    ] as const
  ).filter(([side, , without]) => !action.endsWith(without) || changes.some((change) => change[side] !== null));
  return (
    <ul aria-label="Changed values" className="mt-5 divide-y divide-line rounded-xl border border-line">
      {changes.map((change, i) => (
        <li key={`${change.field}-${i}`} className="px-4 py-3">
          <p className="text-[13px] font-semibold text-ink-950">{change.field}</p>
          <dl className={sides.length > 1 ? 'mt-1.5 grid gap-2 sm:grid-cols-2' : 'mt-1.5'}>
            {sides.map(([side, label]) => (
              <div key={side} className={`min-w-0 rounded-lg px-3 py-2 ${side === 'from' ? 'bg-soft' : 'bg-mint-soft/60'}`}>
                <dt className="text-xs text-ink-600">{label}</dt>
                <dd className="text-sm break-words whitespace-pre-line text-ink-900">{change[side] || <span className="text-ink-500">Empty</span>}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}
