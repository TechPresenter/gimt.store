'use client';

import { MoreMenu, PublishButton, SaveStatus, UndoRedo, VersionsButton } from '../design/bar';
import { useAppearance } from './context';
import { FindSetting } from './find-setting';

/** Name of the tab, search, and the state of the draft: the same on every tab of the shop. */
export function Head() {
  const { tab } = useAppearance();
  return (
    <header className="z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-4 py-2.5 max-xl:sticky max-xl:top-(--topbar) lg:px-5">
      <div className="mr-auto min-w-0 flex-1 basis-40 max-lg:basis-3/5">
        <h1 className="truncate text-lg leading-tight font-semibold tracking-[-0.01em] text-ink-950">{tab.label}</h1>
      </div>
      <FindSetting className="max-lg:order-1 max-lg:flex-1 max-lg:basis-32 lg:w-48 xl:w-60 2xl:w-72" />
      {/* The look of this panel is saved by itself, apart from the design of the shop. */}
      {tab.key !== 'admin' && (
        <>
          <div className="flex items-center gap-0.5 max-lg:order-2">
            <SaveStatus />
            <UndoRedo />
            <span className="max-sm:hidden">
              <VersionsButton />
            </span>
            <MoreMenu />
          </div>
          <PublishButton className="max-sm:px-3.5!" />
        </>
      )}
    </header>
  );
}
