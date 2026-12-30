'use client';

import { Accessibility, Play } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { sectionsOf, sectionTarget } from '@/lib/admin/design/document';
import { useEditor } from '@/lib/admin/design/use-editor';
import { useStudio } from '../../design/studio-ui';
import { Block, Blocks, WIDE } from '../block';
import { SettingsCard } from '../settings-card';

const HOVER = /hover$/;

export function MotionTab() {
  const editor = useEditor();
  const { replay } = useStudio();
  const [at, setAt] = useState(0);

  /** Another section each time, so that all of them can be seen. */
  function play() {
    const sections = sectionsOf(editor.state.doc, editor.state.page).filter(({ hidden }) => !hidden);
    const section = sections[at % Math.max(1, sections.length)];
    if (!section) return;
    const target = sectionTarget(section.id);
    editor.select(target);
    replay(target);
    setAt(at + 1);
  }
  return (
    <Blocks>
      <SettingsCard
        group="motion"
        startsOpen
        onChanged={(field) => !HOVER.test(field) && play()}
        after={
          <Button variant="outline" full icon={<Play size={17} />} onClick={play} className="mt-5">
            Play it in the preview
          </Button>
        }
      />
      <SettingsCard group="hover" startsOpen after={<p className="mt-4 text-[13px] text-ink-500">Point at a product or a button in the preview to try it.</p>} />
      <Block Icon={Accessibility} title="Always considerate" text="Visitors who switched animations off on their phone or computer see the shop without movement, whatever you choose here." className={WIDE} />
    </Blocks>
  );
}
