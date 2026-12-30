'use client';

import { Download } from 'lucide-react';
import type { DownloadLink, LibraryItem } from '@/types/api';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { api, errorMessage } from '@/lib/api-client';
import { fileSize } from '@/lib/format';
import { useSubmit } from '@/lib/use-api';
import { countGoal } from '@/lib/visits';

interface DownloadButtonProps {
  item: LibraryItem;
  file: LibraryItem['files'][number];
  /** After the download has started, e.g. to refresh the number of downloads left. */
  onStarted?: () => void;
}

/** Asks for a link that works once for ten minutes, and opens it straight away. */
export function DownloadButton({ item, file, onStarted }: DownloadButtonProps) {
  const toast = useToast();
  const start = useSubmit(async () => {
    try {
      const { url } = await api.post<DownloadLink>(`/account/library/${item.entitlement_id}/files/${file.id}/link`);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = '';
      anchor.click();
      countGoal({ name: 'download', label: file.title });
      toast.success(`Downloading ${file.title}`);
      // The server counts the download when the browser asks for the file.
      setTimeout(() => onStarted?.(), 1500);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  });
  return (
    <Button size="sm" variant="outline" icon={<Download size={16} aria-hidden />} loading={start.pending} disabled={item.downloads_left < 1} onClick={() => void start.run()} aria-label={`Download ${file.title}`}>
      {file.format} · {fileSize(file.size_bytes)}
    </Button>
  );
}
