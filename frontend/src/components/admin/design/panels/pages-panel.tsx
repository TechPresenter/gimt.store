'use client';

import { Copy, Ellipsis, ExternalLink, FileText, House, Plus, Power, Settings2, Tags, Trash2 } from 'lucide-react';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { isFull, pageTarget } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import type { LandingPage } from '@/types/design';
import { PanelFrame } from '../panel-frame';
import { useStudio } from '../studio-ui';
import { useRemove } from '../use-remove';
import { MENU_BUTTON, PartRow, ProblemSign } from './row';

export function PagesPanel() {
  const editor = useEditor();
  const { open } = useStudio();
  const pages = useEditorState((state) => state.doc.pages);
  const page = useEditorState((state) => state.page);
  const full = isFull('pages', pages.length);

  return (
    <PanelFrame
      title="Pages"
      text="Build own pages for a sale, a course or a campaign"
      footer={
        editor.canEdit && (
          <Button full icon={<Plus size={18} />} disabled={full} onClick={() => open({ kind: 'new-page' })}>
            New page
          </Button>
        )
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
        <PartRow isOn={page === 'home'} onOpen={() => editor.openPage('home')} Icon={House} title="Homepage" note="gimt.store" />
        <PartRow isOn={page === 'offers'} onOpen={() => editor.openPage('offers')} Icon={Tags} title="Offers page" note="/offers" />
      </div>
      <h3 className="mt-5 mb-1.5 px-2.5 text-xs font-semibold text-ink-500">Your own pages</h3>
      {pages.length ? (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
          {pages.map((entry) => (
            <li key={entry.id}>
              <PageRow page={entry} full={full} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border-2 border-dashed border-brand-200 px-4 py-7 text-center text-[13px] text-ink-500">None yet. A page is made of the same sections as the homepage and has its own address.</p>
      )}
    </PanelFrame>
  );
}

function PageRow({ page, full }: { page: LandingPage; full: boolean }) {
  const editor = useEditor();
  const confirm = useConfirm();
  const remove = useRemove();
  const target = pageTarget(page.id);
  const isOn = useEditorState((state) => state.page === target);

  async function onDelete() {
    const sections = page.sections.length;
    if (await confirm({ title: `Delete “${page.title}”?`, text: `The page and its ${sections} ${sections === 1 ? 'section' : 'sections'} disappear from the shop with the next publishing. Links to it will not work any more.`, confirmLabel: 'Delete page', danger: true })) remove(target);
  }

  return (
    <PartRow
      isOn={isOn}
      onOpen={() => editor.select(target)}
      Icon={FileText}
      title={page.title}
      note={`/p/${page.slug}`}
      muted={!page.active}
      badges={
        <>
          <ProblemSign target={target} />
          {!page.active && (
            <TonePill tone="gray" className="px-2! py-0.5! text-xs!">
              Off
            </TonePill>
          )}
        </>
      }
      after={
        <Dropdown
          label={`More for ${page.title}`}
          align="end"
          trigger={<Ellipsis size={18} aria-hidden />}
          triggerClass={MENU_BUTTON}
          items={[
            { label: 'Address and Google', icon: <Settings2 size={16} />, onSelect: () => editor.select(target) },
            { label: 'Open in the shop', icon: <ExternalLink size={16} />, disabled: !page.active, onSelect: () => window.open(`/p/${page.slug}`, '_blank', 'noopener') },
            ...(editor.canEdit
              ? [
                  { label: page.active ? 'Switch off' : 'Switch on', icon: <Power size={16} />, onSelect: () => editor.change(target, 'active', !page.active, `${page.active ? 'Switched off' : 'Switched on'} ${page.title}`) },
                  { label: 'Duplicate', icon: <Copy size={16} />, disabled: full, onSelect: () => editor.copyPage(page.id) },
                  null,
                  { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete() },
                ]
              : []),
          ]}
        />
      }
    />
  );
}
