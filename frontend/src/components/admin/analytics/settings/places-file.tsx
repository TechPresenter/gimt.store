'use client';

import { Download, MapPinned, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Outside, useIsSuperAdmin } from '@/components/admin/integrations/parts';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FileDrop } from '@/components/ui/file-drop';
import { Spinner } from '@/components/ui/spinner';
import { adminApi } from '@/lib/admin/api';
import { ApiError, errorMessage } from '@/lib/api-client';
import { date, fileSize, isoDate } from '@/lib/format';
import type { AnalyticsSettings, LocationFile } from '@/types/analytics';
import { LocationCredit } from '../shared/location-credit';

interface PlacesFileProps {
  file: LocationFile | null;
  onChange: (settings: AnalyticsSettings) => void;
}

/** What the server takes; it says so itself when its own limit is lower. */
const MAX_BYTES = 300 * 1024 * 1024;
const LOOK_AGAIN = 10_000;
const LOOKS = 60;

export function PlacesFile({ file, onChange }: PlacesFileProps) {
  const isSuper = useIsSuperAdmin();
  const confirm = useConfirm();
  const toast = useToast();
  const [work, setWork] = useState<'fetch' | 'upload' | null>(null);
  const [percent, setPercent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const isGone = useRef(false);
  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
    };
  }, []);

  function done(settings: AnalyticsSettings) {
    onChange(settings);
    toast.success('The file is installed. New visits now show their state and city.');
  }

  async function run(kind: 'fetch' | 'upload', action: () => Promise<AnalyticsSettings>) {
    setWork(kind);
    setPercent(0);
    setError(null);
    try {
      done(await action());
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setWork(null);
    }
  }

  /** A slow connection takes longer than a request may last. The server goes on, so the page looks again until the file is there. */
  async function fetchFile(): Promise<AnalyticsSettings> {
    try {
      return await adminApi.post<AnalyticsSettings>('/analytics/location/fetch');
    } catch (cause) {
      if (!(cause instanceof ApiError) || (cause.status > 0 && cause.status < 500)) throw cause;
      for (let look = 0; look < LOOKS && !isGone.current; look++) {
        await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN));
        const settings = await adminApi.get<AnalyticsSettings>('/analytics/settings', { quiet: true }).catch(() => null);
        if (settings?.location && settings.location.built_at !== file?.built_at) return settings;
      }
      throw new Error('The file did not arrive. Try again later, or download it from db-ip.com yourself and choose it below.');
    }
  }

  async function askToFetch() {
    const yes = await confirm({
      title: 'Get the free file with places?',
      text: 'Your server downloads “IP to City Lite” from db-ip.com. The file has about 60 MB and takes about 130 MB of space on the server. It is free under the licence CC BY 4.0, which asks for a link to DB-IP next to the places; the panel shows it by itself.',
      confirmLabel: 'Get the file',
    });
    if (yes) await run('fetch', fetchFile);
  }

  async function askToDelete() {
    let settings: AnalyticsSettings | undefined;
    const yes = await confirm({
      title: 'Delete the file with places?',
      text: 'From then on only the country of new visits is known. Places that are already counted stay. You can get the file again at any time.',
      confirmLabel: 'Delete file',
      danger: true,
      run: async () => {
        settings = await adminApi.del<AnalyticsSettings>('/analytics/location');
      },
    });
    if (!yes || !settings) return;
    onChange(settings);
    toast.success('File deleted');
  }

  const isNewest = !!file && isoDate(file.built_at).slice(0, 7) === isoDate(new Date()).slice(0, 7);
  return (
    <div id="places" className="scroll-mt-32">
      <ChartCard title="States and cities" help="A file on your server that knows where an internet address is" icon={<MapPinned />} action={file ? <TonePill tone="mint">Installed</TonePill> : <TonePill tone="gray">Not installed</TonePill>}>
        {file ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
            <Fact label="File" value={file.name} />
            <Fact label="Made on" value={date(file.built_at)} />
            <Fact label="Size" value={fileSize(file.size)} />
            <Fact label="Knows" value={file.has_cities ? 'States and cities' : 'Only countries'} />
          </dl>
        ) : (
          <p className="text-sm text-ink-600">Shows the state and city of new visits. The internet address itself is never stored.</p>
        )}
        {file && <p className="mt-3 text-[13px] text-ink-600">{isNewest ? 'This is the file of this month. ' : 'There is a new file every month. Every few months is often enough. '}<LocationCredit credit={file.credit} /></p>}

        {isSuper ? (
          <div className="mt-4 grid gap-4 border-t border-line pt-4">
            {work === 'fetch' ? (
              <p role="status" className="flex items-center gap-2.5 text-sm text-ink-900">
                <Spinner /> Your server is getting the file. This can take some minutes. You may leave this page meanwhile.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {!isNewest && (
                  <Button variant={file ? 'outline' : 'primary'} icon={<Download size={16} />} disabled={work !== null} onClick={() => void askToFetch()}>
                    {file ? 'Get the newest file' : 'Get the free file'}
                  </Button>
                )}
                {file && (
                  <Button variant="outline" icon={<Trash2 size={16} />} disabled={work !== null} onClick={() => void askToDelete()} className="text-rose!">
                    Delete the file
                  </Button>
                )}
              </div>
            )}
            {error && <Alert tone="error">{error}</Alert>}
            {work === 'upload' ? (
              <div role="status" className="text-sm text-ink-900">
                {percent < 100 ? `Uploading: ${percent}%` : 'Your server is checking the file.'}
                <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-track">
                  <span className="block h-full rounded-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
                </span>
              </div>
            ) : (
              <div>
                <FileDrop label="Or choose a file yourself: .mmdb or .mmdb.gz" accept=".mmdb,.gz" maxBytes={MAX_BYTES} files={[]} disabled={work !== null} onChange={([own]) => own && void run('upload', () => adminApi.upload<AnalyticsSettings>('/analytics/location', { file: own }, setPercent))} />
                <p className="mt-2 text-[13px] text-ink-600">
                  The free one is “IP to City Lite” in the format MMDB, on the <Outside href="https://db-ip.com/db/download/ip-to-city-lite">website of DB-IP</Outside>.
                </p>
              </div>
            )}
          </div>
        ) : (
          !file && <p className="mt-3 text-[13px] text-ink-600">Only a Super Admin can install it.</p>
        )}
      </ChartCard>
    </div>
  );
}

const messageOf = (cause: unknown) => (cause instanceof ApiError && cause.fields.file) || (cause instanceof Error && !(cause instanceof ApiError) ? cause.message : errorMessage(cause));

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="min-w-0">
    <dt className="text-[12.5px] text-ink-500">{label}</dt>
    <dd className="mt-0.5 font-semibold text-ink-950">{value}</dd>
  </div>
);
