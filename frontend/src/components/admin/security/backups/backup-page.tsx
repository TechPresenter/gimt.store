'use client';

import { DatabaseBackup, Download, FileCheck2, HardDrive, History, RotateCcw, Server, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { RowMenu } from '@/components/admin/catalog/row-menu';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Hint } from '@/components/admin/kit/hint';
import { PageHeader } from '@/components/admin/kit/page-header';
import { PasswordConfirm } from '@/components/admin/kit/password-confirm';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Loaded } from '@/components/admin/kit/states';
import { Stacked } from '@/components/admin/ops/shared';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Spinner } from '@/components/ui/spinner';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { refreshShop } from '@/lib/admin/refresh-shop';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { dateTime, fileSize, number } from '@/lib/format';
import type { Backup, Backups } from '@/types/security';
import { StatePill } from '../shared';
import { RestoreDialog } from './restore-dialog';
import { ScheduleCard } from './schedule-card';

const PATH = '/security/backups';

/** One that could not be made leaves an entry with the reason, but no file. */
const hasFile = ({ size }: Backup) => size > 0;

/** What the server is doing for this window; everything else waits for it. */
type Work = { kind: 'make' } | { kind: 'check' | 'download' | 'restore'; id: number };

export function BackupPage() {
  const { user, can, refresh } = useAdmin();
  const canEdit = can('staff', 'edit');
  const toast = useToast();
  const backups = useAdminData<Backups>(PATH);
  const { setData, reload } = backups;
  const [work, setWork] = useState<Work | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const deleting = usePanel<Backup>();
  const restoring = usePanel<Backup>();
  const [doomed, chosen] = [deleting.item, restoring.item];
  /** Closed while the server still works, the dialog can no longer show what went wrong. */
  const isDialogOpen = useRef(false);

  async function during<T>(next: Work, action: () => Promise<T>): Promise<T> {
    setWork(next);
    setProblem(null);
    try {
      return await action();
    } finally {
      setWork(null);
    }
  }
  /** Shows what came of it. After a failure the list is asked for again: the server may have marked a backup as failed. */
  async function change(next: Work, action: () => Promise<Backups>, done: (answer: Backups) => string) {
    try {
      const answer = await during(next, action);
      setData(answer);
      toast.success(done(answer));
    } catch (error) {
      setProblem(errorMessage(error));
      reload();
    }
  }

  const make = () => change({ kind: 'make' }, () => adminApi.post<Backups>(PATH), () => 'Backup made and checked');
  const check = ({ id }: Backup) =>
    change({ kind: 'check', id }, () => adminApi.post<Backups>(`${PATH}/${id}/check`), ({ items }) => (items.find((item) => item.id === id)?.state === 'failed' ? 'Checked: this backup is damaged' : 'This backup is complete'));
  const download = ({ id, created_at }: Backup) =>
    during({ kind: 'download', id }, () => adminApi.download(`${PATH}/${id}/download`, `gimt-${created_at.slice(0, 16).replace(/[T:]/g, '-')}.gimtbackup`)).catch((error: unknown) => setProblem(errorMessage(error)));
  const restore = ({ id }: Backup, proof: { password: string; confirm: string }) =>
    during({ kind: 'restore', id }, () => adminApi.post<{ restored_at: string }>(`${PATH}/${id}/restore`, proof)).catch((error: unknown) => {
      if (!isDialogOpen.current) setProblem(errorMessage(error));
      throw error;
    });

  const isBusy = !!work;
  const columns: AdminColumn<Backup>[] = [
    {
      key: 'when',
      header: 'Backup',
      phone: 'title',
      cell: ({ created_at, by, error }) => (
        <Stacked
          note={
            <>
              {by}
              {error && <span className="mt-0.5 block max-w-md text-ink-900">{error}</span>}
            </>
          }
        >
          <span className="font-semibold whitespace-nowrap">{dateTime(created_at)}</span>
        </Stacked>
      ),
    },
    { key: 'size', header: 'Size', align: 'right', cell: (backup) => (hasFile(backup) ? fileSize(backup.size) : '–') },
    { key: 'tables', header: 'Tables', align: 'right', from: 'lg', cell: (backup) => (hasFile(backup) ? <Stacked note={`${number(backup.rows)} rows`}>{number(backup.tables)}</Stacked> : '–') },
    { key: 'checked', header: 'Checked', className: 'whitespace-nowrap', cell: ({ checked_at }) => (checked_at ? <span title={dateTime(checked_at)}>{timeAgo(checked_at)}</span> : '–') },
    { key: 'state', header: 'State', phone: 'aside', cell: ({ state }) => <StatePill of="backup" state={state} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (backup) => {
        const mine = work && 'id' in work && work.id === backup.id ? work.kind : null;
        if (backup.state === 'working' || !canEdit) return null;
        const isReady = backup.state === 'ready';
        return (
          <span className="inline-flex items-center gap-1.5">
            {isReady && (
              <Button size="sm" variant="outline" icon={<Download size={15} />} aria-label={`Download the backup of ${dateTime(backup.created_at)}`} loading={mine === 'download'} disabled={isBusy} onClick={() => void download(backup)}>
                Download
              </Button>
            )}
            {mine && mine !== 'download' ? (
              <span className="inline-flex size-9 items-center justify-center text-accent">
                <Spinner />
              </span>
            ) : (
              <RowMenu
                name={`the backup of ${dateTime(backup.created_at)}`}
                items={[
                  hasFile(backup) && { label: 'Check again', icon: <FileCheck2 size={17} />, disabled: isBusy, onSelect: () => void check(backup) },
                  isReady && user.role === 'super_admin' && { label: 'Restore', icon: <RotateCcw size={17} />, disabled: isBusy, onSelect: () => restoring.show(backup) },
                  { label: 'Delete', icon: <Trash2 size={17} />, danger: true, disabled: isBusy, onSelect: () => deleting.show(backup) },
                ]}
              />
            )}
          </span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title="Backups"
        actions={
          canEdit && (
            <Button icon={<DatabaseBackup size={17} />} loading={work?.kind === 'make'} disabled={isBusy} onClick={() => void make()}>
              Back up now
            </Button>
          )
        }
      />
      <Loaded of={backups}>
        {(data) => (
          <div className="grid gap-4">
            <WorkNote work={work} isElsewhere={data.items.some(({ state }) => state === 'working')} onLook={reload} />
            {problem && (
              <Alert tone="error" title="That did not work">
                {problem}
              </Alert>
            )}
            <Numbers {...data} />
            <ChartCard title="All backups" icon={<History />} footer={<KeepElsewhere />} flush>
              <div className="border-t border-line">
                <DataTable
                  caption="Backups"
                  columns={columns}
                  rows={data.items}
                  rowKey={(backup) => backup.id}
                  empty={<EmptyState compact icon={<DatabaseBackup />} title="No backups yet" text="Every backup appears here with its size and the result of its check." />}
                />
              </div>
            </ChartCard>
            <ScheduleCard backups={data} onSaved={setData} />
          </div>
        )}
      </Loaded>
      {doomed && (
        <PasswordConfirm
          key={`delete-${deleting.key}`}
          open={deleting.open}
          onClose={deleting.close}
          title={`Delete the backup of ${dateTime(doomed.created_at)}?`}
          text="Nobody can bring it back."
          confirmLabel="Delete backup"
          danger
          run={(password) => adminApi.del<Backups>(`${PATH}/${doomed.id}`, { body: { password } })}
          onDone={(answer) => {
            setData(answer);
            toast.success('Backup deleted');
          }}
        />
      )}
      {chosen && (
        <RestoreDialog
          key={`restore-${restoring.key}`}
          backup={chosen}
          open={restoring.open}
          onClose={() => {
            isDialogOpen.current = false;
            restoring.close();
          }}
          run={(proof) => {
            isDialogOpen.current = true;
            return restore(chosen, proof);
          }}
          onDone={() => {
            toast.success(`The shop is as it was on ${dateTime(chosen.created_at)}`);
            reload();
            refresh();
            void refreshShop();
          }}
        />
      )}
    </>
  );
}

const WORDS: Record<Work['kind'], string> = {
  make: 'The backup is being made and read back.',
  check: 'The backup is being read from beginning to end.',
  download: 'The file is being fetched.',
  restore: 'The backup is being restored. The shop is closed until this is done.',
};

function WorkNote({ work, isElsewhere, onLook }: { work: Work | null; isElsewhere: boolean; onLook: () => void }) {
  if (work) {
    return (
      <Alert
        title={
          <span className="flex items-center gap-2.5">
            {WORDS[work.kind]} <Spinner />
          </span>
        }
      >
        This can take some minutes. Keep this page open.
      </Alert>
    );
  }
  if (!isElsewhere) return null;
  return (
    <Alert
      title="A backup is being made right now"
      action={
        <Button size="sm" variant="outline" onClick={onLook}>
          Look again
        </Button>
      }
    />
  );
}

function Numbers({ items, free, database }: Backups) {
  const ready = items.filter(({ state }) => state === 'ready');
  const last = ready.reduce<Backup | null>((newest, backup) => (newest && newest.created_at > backup.created_at ? newest : backup), null);
  return (
    <StatRow columns={free === null ? 3 : 4}>
      <StatCard label="Last good backup" icon={<FileCheck2 />} value={last ? timeAgo(last.created_at) : 'None yet'} />
      <StatCard label="Backups" icon={<DatabaseBackup />} value={number(ready.length)} note={ready.length ? `${fileSize(ready.reduce((sum, { size }) => sum + size, 0))} together` : undefined} />
      <StatCard label="Database" icon={<Server />} value={fileSize(database)} />
      {free !== null && <StatCard label="Free room" icon={<HardDrive />} value={fileSize(free)} />}
    </StatRow>
  );
}

const KeepElsewhere = () => (
  <div>
    Download one from time to time and keep it on another computer: if this server is lost, its backups are lost too. Pictures and e-book files are not in a backup.{' '}
    <Hint label="a copy on another computer" text="The file is encrypted and can only be read with the APP_KEY from the file backend/.env. Keep that key in a safe place of its own. Pictures and e-book files are in the folders backend/public/media and backend/storage and have to be copied separately." />
  </div>
);
