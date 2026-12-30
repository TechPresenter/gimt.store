'use client';

import { Zap } from 'lucide-react';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { Button } from '@/components/ui/button';
import { date, dateTime } from '@/lib/format';
import type { SeoSpeedResults } from '@/types/seo';
import { ScoreRing } from '../shared';
import { ALL, LIGHTHOUSE, METRICS, valueText } from './metrics';
import { RatedValue } from './vital-parts';

export interface Chosen {
  name: string;
  /** "Phone" or "Computer" */
  label: string;
  results: SeoSpeedResults;
}

/** Everything Google measured in the last test of one page. */
export function ResultPanel({ chosen, open, onClose }: { chosen: Chosen | null; open: boolean; onClose: () => void }) {
  const result = chosen?.results.result;
  const { lab = {}, field = {}, field_scope = null, advice = [] } = result?.metrics ?? {};
  const history = chosen?.results.history ?? [];
  return (
    <SlideOver
      open={open}
      onClose={onClose}
      wide
      title={chosen ? `${chosen.name}: ${chosen.label.toLowerCase()}` : 'Speed'}
      description={result?.path}
      footer={
        <div className="flex justify-end">
          <Button onClick={onClose}>Close</Button>
        </div>
      }
    >
      {result?.score != null && (
        <div className="grid gap-6 text-sm">
          <div className="flex items-center gap-4">
            <ScoreRing score={result.score} limits={LIGHTHOUSE} />
            <p>
              Measured by Google {result.finished_at && `on ${dateTime(result.finished_at)}`}. 90 and more is good. The score of the same page changes a little from test to test, so watch the direction rather than single points.
            </p>
          </div>
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">Measured values</caption>
            <thead className="text-[13px] text-ink-900">
              <tr className="border-b border-line">
                <th scope="col" className="py-2 font-semibold">
                  Value
                </th>
                <th scope="col" className="px-2 py-2 text-right font-semibold">
                  Google’s test
                </th>
                <th scope="col" className="py-2 text-right font-semibold">
                  Real visitors
                </th>
              </tr>
            </thead>
            <tbody>
              {ALL.map((metric) => (
                <tr key={metric} className="border-b border-line">
                  <th scope="row" className="py-2 font-normal">
                    <span className="block font-medium text-ink-900">{METRICS[metric].label}</span>
                    <span className="block text-xs text-ink-500">
                      {METRICS[metric].text}, good up to {valueText(metric, METRICS[metric].good)}
                    </span>
                  </th>
                  {[lab[metric], field[metric]?.value].map((value, i) => (
                    <td key={i} className="px-2 py-2 text-right last:pr-0">
                      <RatedValue name={metric} value={value ?? null} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-[13px]">
            {field_scope === null && 'Too few people with Chrome have visited the shop in the last 28 days, so Google has no numbers of real visitors yet.'}
            {field_scope === 'site' && 'Real visitors: this page has too few, so the numbers are those of the whole shop in the last 28 days.'}
            {field_scope === 'page' && 'Real visitors: everybody with Chrome who opened this page in the last 28 days.'}
          </p>
          {advice.length > 0 && (
            <section>
              <h3 className="mb-2 text-[15px]">What would help most</h3>
              <ul className="grid gap-2">
                {advice.map(({ title, saving }) => (
                  <li key={title} className="flex gap-2.5">
                    <Zap size={16} aria-hidden className="mt-0.5 shrink-0 text-accent" />
                    <span>
                      <span className="text-ink-900">{title}</span>
                      {saving && <span className="block text-[13px] text-ink-500">{saving}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {history.length > 1 && (
            <section>
              <h3 className="mb-2 text-[15px]">History</h3>
              <TrendChart label="Score of the last tests" across="Test" series={[{ key: 'score', label: 'Score' }]} range={[0, 100]} data={history.map(({ at, score }) => ({ label: date(at).slice(0, -5), title: dateTime(at), values: { score } }))} className="h-60" />
            </section>
          )}
        </div>
      )}
    </SlideOver>
  );
}
