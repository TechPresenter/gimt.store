'use client';

import { CalendarDays, ChevronDown, Download, Files, Link2, MapPin, MonitorSmartphone, Split, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { buttonClass } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Spinner } from '@/components/ui/spinner';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import type { Dimension } from '@/types/analytics';
import type { Traffic } from '../shared/use-traffic';

const FILES = [
  { by: 'day', label: 'Every day', Icon: CalendarDays },
  { by: 'channel', label: 'Channels', Icon: Split },
  { by: 'source', label: 'Sources', Icon: Link2 },
  { by: 'page', label: 'Pages', Icon: Files },
  { by: 'country', label: 'Countries', Icon: MapPin },
  { by: 'device', label: 'Devices', Icon: MonitorSmartphone },
] as const satisfies { by: Dimension; label: string; Icon: LucideIcon }[];

/** The numbers of the chosen period and filters as files for Excel. */
export function DownloadMenu({ traffic: { query, range } }: { traffic: Traffic }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function save(by: Dimension) {
    setBusy(true);
    try {
      await adminApi.download('/analytics/table', `visits-${by}-${range.from}-${range.to}.csv`, { ...query, by, format: 'csv' });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dropdown
      align="end"
      triggerClass={buttonClass({ variant: 'outline' })}
      trigger={
        <>
          {busy ? <Spinner size={16} label="Preparing the file" /> : <Download size={16} aria-hidden />} Download <ChevronDown size={15} aria-hidden />
        </>
      }
      header={
        <>
          <p className="font-semibold text-ink-950">For Excel (CSV)</p>
          <p className="text-[13px] text-ink-500">This period, with the filters</p>
        </>
      }
      items={FILES.map(({ by, label, Icon }) => ({ key: by, label, icon: <Icon size={16} />, disabled: busy, onSelect: () => void save(by) }))}
    />
  );
}
