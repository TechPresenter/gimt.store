'use client';

import { Activity } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/cn';
import type { LiveTraffic } from '@/types/analytics';
import { GOALS } from '../shared/names';
import { agoAt } from './use-live';

type Event = LiveTraffic['events'][number];

/** What happened last. As high as the cards beside it, with a list that scrolls inside. */
export function EventStream({ events, now }: { events: Event[]; now: string }) {
  // Only what arrives later slides in, not the whole list at the start.
  const [known] = useState(() => new Set(events.map(({ id }) => id)));
  return (
    <ChartCard title="What happens" icon={<Activity />} flush className="xl:min-h-120">
      {events.length ? (
        <div className="relative min-h-0 flex-1 border-t border-line">
          <ol aria-label="What happens on the website" tabIndex={0} className="overflow-y-auto overscroll-contain focus-visible:-outline-offset-2 max-xl:max-h-112 xl:absolute xl:inset-0">
            {events.map((event) => {
              const { label, Icon } = GOALS[event.name];
              return (
                <li key={event.id} className={cn('grid grid-rows-[1fr]', !known.has(event.id) && 'transition-[grid-template-rows,opacity] duration-500 starting:grid-rows-[0fr] starting:opacity-0')}>
                  <div className="min-h-0 overflow-hidden">
                    <div className="flex gap-3 border-b border-line px-4.5 py-2.5">
                      <span aria-hidden className={cn('flex size-8 shrink-0 items-center justify-center rounded-[10px]', event.name === 'purchase' ? 'bg-mint-soft text-mint-ink' : event.name === 'view' ? 'bg-tile-7 text-ink-600' : 'bg-brand-50 text-brand-700')}>
                        <Icon size={16} />
                      </span>
                      <div className="min-w-0 flex-1 text-[13.5px] leading-snug">
                        <p className="flex items-baseline justify-between gap-3">
                          <span className="font-medium text-ink-950">{label}</span>
                          <time dateTime={event.at} className="shrink-0 text-xs text-ink-500 tabular-nums">
                            {agoAt(event.at, now)}
                          </time>
                        </p>
                        <p title={event.label ?? event.path} className="truncate text-ink-600">
                          {event.label || event.path}
                        </p>
                        <p className="truncate text-xs text-ink-500">{event.place || 'Place not known'}</p>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ) : (
        <EmptyState compact icon={<Activity />} title="Nothing yet" text="Opened pages, searches, carts and orders appear here as they happen." className="my-auto" />
      )}
    </ChartCard>
  );
}
