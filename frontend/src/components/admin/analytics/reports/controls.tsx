'use client';

import { ChartColumn, ChartLine, ChartPie, Plus, Rows3, X } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { SortableList } from '@/components/admin/kit/sortable-list';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { IconButton } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Select } from '@/components/ui/input';
import { SlidersHorizontal } from 'lucide-react';
import { presetOf } from '@/lib/admin/dates';
import type { Dimension, ReportConfig, ReportMetric } from '@/types/analytics';
import { DIMENSIONS, metricLabel, METRICS } from '../shared/names';
import { GROUPS, isTime, METRIC_KEYS, periodText, rangeOf } from './config';

const VIEWS: { value: ReportConfig['chart']; label: string; icon: ReactNode }[] = [
  { value: 'bars', label: 'Bars', icon: <ChartColumn /> },
  { value: 'share', label: 'Share', icon: <ChartPie /> },
  { value: 'line', label: 'Line over time', icon: <ChartLine /> },
  { value: 'none', label: 'Only the table', icon: <Rows3 /> },
];

/** What the report shows. Every change is applied at once. */
export function Controls({ config, onChange }: { config: ReportConfig; onChange: (next: Partial<ReportConfig>) => void }) {
  const id = useId();
  const { by, then, metrics, sort, chart, period } = config;
  const preset = presetOf(rangeOf(config));
  const nameOf = (metric: ReportMetric) => metricLabel(metric, by);
  const free = METRIC_KEYS.filter((metric) => !metrics.includes(metric));
  return (
    <ChartCard title="Set up" icon={<SlidersHorizontal />}>
      <div className="grid gap-4.5">
        <Field label="Rows">
          <Select value={by} onChange={(e) => onChange({ by: e.target.value as Dimension })}>
            <Choices />
          </Select>
        </Field>
        <Field label="Then split by">
          <Select value={then ?? ''} placeholder="Nothing else" onChange={(e) => onChange({ then: (e.target.value || null) as Dimension | null })}>
            <Choices without={by} />
          </Select>
        </Field>
        <div role="group" aria-labelledby={`${id}-numbers`}>
          <p id={`${id}-numbers`} className="mb-1.5 text-[13px] font-semibold text-ink-900">
            Numbers
          </p>
          <SortableList
            label="Numbers in the report"
            items={metrics}
            itemKey={(metric) => metric}
            itemLabel={nameOf}
            onChange={(next) => onChange({ metrics: next })}
            className="grid gap-1"
            itemClass="flex min-h-9 items-center rounded-lg bg-brand-50 pl-2.5 text-[13px] font-medium text-brand-800"
          >
            {(metric, _, handle) => (
              <>
                <span className="min-w-0 flex-1 truncate" title={METRICS[metric].text}>
                  {nameOf(metric)}
                </span>
                {metrics.length > 1 && handle}
                <IconButton size="sm" label={`Remove ${nameOf(metric)}`} icon={<X size={15} />} disabled={metrics.length === 1} onClick={() => onChange({ metrics: metrics.filter((one) => one !== metric) })} />
              </>
            )}
          </SortableList>
          {free.length > 0 && (
            <ul aria-label="Add a number" className="mt-2 flex flex-wrap gap-1.5">
              {free.map((metric) => (
                <li key={metric}>
                  <button type="button" title={METRICS[metric].text} aria-label={`Add ${nameOf(metric)}`} onClick={() => onChange({ metrics: [...metrics, metric] })} className="inline-flex min-h-8 items-center gap-1 rounded-full border border-dashed border-edge px-2.5 text-[12.5px] font-medium text-ink-900 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700">
                    <Plus size={13} aria-hidden /> {nameOf(metric)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Field label="Main number" hint={isTime(by) ? 'Drawn in the chart. The rows stay in the order of time.' : 'Sorts the rows, highest first, and is drawn in the chart.'}>
          <Select value={sort} options={metrics.map((metric) => ({ value: metric, label: nameOf(metric) }))} onChange={(e) => onChange({ sort: e.target.value as ReportMetric })} />
        </Field>
        <div>
          <p className="mb-1.5 text-[13px] font-semibold text-ink-900">
            Chart<span className="font-normal text-ink-500">: {VIEWS.find((view) => view.value === chart)?.label}</span>
          </p>
          <ViewSwitch label="Chart" value={chart} options={VIEWS} onChange={(next) => onChange({ chart: next })} iconsOnly className="grid! w-full grid-cols-4" />
        </div>
        <Switch
          label="The period moves along"
          hint={typeof period === 'string' ? `“${periodText(config)}” always ends with the current day or month.` : preset ? 'Always the same days.' : 'Always the same days. Choose a period such as “Last 30 days” to let it move along.'}
          checked={typeof period === 'string'}
          disabled={typeof period === 'object' && !preset}
          onChange={(moves) => onChange({ period: moves && preset ? preset.key : rangeOf(config) })}
        />
      </div>
    </ChartCard>
  );
}

const Choices = ({ without }: { without?: Dimension }) =>
  GROUPS.map((group) => (
    <optgroup key={group.label} label={group.label}>
      {group.items
        .filter((item) => item !== without)
        .map((item) => (
          <option key={item} value={item}>
            {DIMENSIONS[item]}
          </option>
        ))}
    </optgroup>
  ));
