'use client';

import { ArrowLeft, Maximize2, Minimize2 } from 'lucide-react';
import { IconButton } from '@/components/ui/button';
import { SmartLink } from '@/components/ui/smart-link';
import { DeviceSwitch, MoreMenu, PageMenu, PublishButton, SaveStatus, TryButton, UndoRedo, VersionsButton } from './bar';
import { usePanels, useStudio } from './studio-ui';

const Divider = () => <span aria-hidden className="mx-1 h-7 w-px shrink-0 bg-line" />;

export function TopBar() {
  const { viewing } = useStudio();
  const { isWide, setWide, setPanel } = usePanels();
  return (
    <header className="flex items-center gap-1.5 border-b border-line bg-surface px-3">
      <h1 className="sr-only">Design studio</h1>
      <SmartLink href="/admin/appearance/website" title="Back to Appearance" className="flex size-10 shrink-0 items-center justify-center rounded-btn text-ink-900 hover:bg-brand-50 hover:text-brand-700">
        <ArrowLeft size={20} aria-hidden />
        <span className="sr-only">Back to Appearance</span>
      </SmartLink>
      <PageMenu onOpen={() => setPanel('sections')} />
      <Divider />
      <UndoRedo />
      <div className="mx-auto flex items-center gap-1.5">
        <DeviceSwitch />
        <TryButton />
        <IconButton label={isWide ? 'Show the panels (Ctrl+\\)' : 'Hide the panels (Ctrl+\\)'} aria-pressed={isWide} disabled={!!viewing} icon={isWide ? <Minimize2 size={18} /> : <Maximize2 size={18} />} onClick={() => setWide(!isWide)} />
      </div>
      <SaveStatus />
      <Divider />
      <VersionsButton />
      <MoreMenu />
      <PublishButton className="ml-1" />
    </header>
  );
}
