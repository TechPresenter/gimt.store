'use client';

import { BookOpenCheck } from 'lucide-react';
import Link from 'next/link';
import type { LibraryItem } from '@/types/api';
import { Badge } from '@/components/ui/badge';
import { Feature } from '@/components/providers/features';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { Skeleton } from '@/components/ui/skeleton';
import { date, plural } from '@/lib/format';
import { routes } from '@/lib/urls';
import { useApi } from '@/lib/use-api';
import { AccountHeading } from './account-shell';
import { DownloadButton } from './download-button';
import { LoadError } from './load-error';

export function LibraryView() {
  const { data, error, reload } = useApi<LibraryItem[]>('/account/library');
  return (
    <>
      <AccountHeading title="My e-books" text="Every download link works once and for ten minutes. You can always make a new one here." />
      {error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : !data ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <Skeleton className="h-44 rounded-card" />
          <Skeleton className="h-44 rounded-card" />
        </div>
      ) : !data.length ? (
        <Card>
          <EmptyState icon={<BookOpenCheck />} title="Your library is empty" text="E-books, notes and practice papers you buy are kept here." action={<Feature name="ebooks"><Button href={routes.ebooks}>Browse e-books</Button></Feature>} />
        </Card>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {data.map((item) => (
            <li key={item.entitlement_id}>
              <Card className="flex h-full gap-4 sm:gap-5">
                <MediaImage src={item.product.image} alt="" width={96} height={120} className="h-28 w-20 shrink-0 rounded-lg bg-soft object-contain p-1 sm:h-32 sm:w-24" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <h2 className="text-[15px] leading-snug">
                    <Link href={routes.product(item.product.slug)} className="hover:text-brand-700">
                      {item.product.name}
                    </Link>
                  </h2>
                  {item.product.authors.length > 0 && <p className="mt-0.5 truncate text-[13px] text-ink-500">{item.product.authors.join(', ')}</p>}
                  <p className="mt-1 text-xs text-ink-500">
                    Bought on {date(item.purchased_at)} ·{' '}
                    <Link href={routes.order(item.order_number)} className="font-medium text-brand-700 hover:underline">
                      {item.order_number}
                    </Link>
                  </p>
                  <p className="mt-2">
                    <Badge tone={item.downloads_left > 1 ? 'mint' : item.downloads_left === 1 ? 'amber' : 'rose'}>
                      {item.downloads_left > 0 ? `${plural(item.downloads_left, 'download')} left` : 'No downloads left'}
                    </Badge>
                  </p>
                  <div className="mt-auto space-y-2 pt-3">
                    {item.files.map((file) => (
                      <div key={file.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                        <span className="min-w-0 flex-1 basis-32 text-[13px] font-medium text-ink-900">{file.title}</span>
                        <DownloadButton item={item} file={file} onStarted={reload} />
                      </div>
                    ))}
                    {!item.files.length && <p className="text-[13px] text-ink-500">The files are being prepared. Please look again a little later.</p>}
                    {item.downloads_left < 1 && (
                      <p className="text-[13px]">
                        Need another copy?{' '}
                        <Link href={routes.contact} className="font-semibold text-brand-700 hover:underline">
                          Contact us
                        </Link>
                      </p>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
