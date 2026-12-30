'use client';

import { Braces, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { locate } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import type { CustomCss } from '@/types/design';
import { Segmented } from '../../design/controls/parts';
import { useStudio } from '../../design/studio-ui';
import { Block, Blocks, WIDE } from '../block';
import { CodeEditor } from '../code-editor';
import { Scripts } from '../scripts';

export const CodeTab = () => (
  <Blocks>
    <CssCard />
    <Scripts />
  </Blocks>
);

type Part = keyof CustomCss;
const PARTS = [
  { value: 'all', label: 'All devices', hint: 'These rules count everywhere.' },
  { value: 'desktop', label: 'Computers', hint: 'Only on windows from 1024 pixels on.' },
  { value: 'tablet', label: 'Tablets', hint: 'Only on windows from 768 to 1023 pixels.' },
  { value: 'phone', label: 'Phones', hint: 'Only on windows below 768 pixels.' },
] as const;

const EXAMPLES: { label: string; css: string }[] = [
  { label: 'Rounder product pictures', css: '/* Rounder product pictures */\n[data-product-card] img {\n  border-radius: 16px;\n}' },
  { label: 'Larger prices', css: '/* Larger prices */\n[data-price] {\n  font-size: 1.15em;\n}' },
  { label: 'Soft page background', css: '/* Soft page background */\nbody {\n  background: linear-gradient(180deg, var(--color-soft), var(--color-page) 40rem);\n}' },
];

function CssCard() {
  const editor = useEditor();
  const { setDevice } = useStudio();
  const css = useEditorState((state) => state.doc.css);
  const problems = useEditorState((state) => state.save.problems);
  const refused = useEditorState((state) => state.save.errors);
  const [part, setPart] = useState<Part>('all');
  const errors = Object.fromEntries(Object.entries({ ...problems, ...refused }).filter(([path]) => locate(editor.state.doc, path).target === 'css' || path.startsWith('css')).map(([path, message]) => [path.replace(/^css\.?/, ''), message]));
  const chosen = PARTS.find(({ value }) => value === part) ?? PARTS[0];

  const set = (next: string) => editor.apply({ ...editor.state.doc, css: { ...editor.state.doc.css, [part]: next } }, { label: 'Custom CSS', merge: `css ${part}` });
  return (
    <Block
      id="css"
      Icon={Braces}
      title="Custom CSS"
      text="Own style rules, on top of everything else. They are part of the draft and appear in the preview while you type."
      className={WIDE}
    >
      <Segmented
        label="Rules for"
        value={part}
        onChange={(next) => {
          setPart(next);
          if (next !== 'all') setDevice(next);
        }}
        options={PARTS.map(({ value, label }) => ({ value, label: `${label}${css[value].trim() ? ' •' : ''}` }))}
        className="mb-2 flex-wrap"
      />
      <p className="mb-2 text-[13px] text-ink-500">{chosen.hint}</p>
      <CodeEditor key={part} language="css" label={`CSS for ${chosen.label.toLowerCase()}`} value={css[part]} error={errors[part] ?? errors['']} disabled={!editor.canEdit} placeholder={'.my-class {\n  color: var(--color-brand-600);\n}'} onChange={set} />
      {Object.keys(errors).some((key) => key && key !== part) && <p className="mt-2 text-[13px] font-semibold text-rose">There is also a mistake in the rules for {PARTS.filter(({ value }) => value !== part && errors[value]).map(({ label }) => label.toLowerCase()).join(' and ')}.</p>}
      {editor.canEdit && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[13px] font-semibold text-ink-900">Examples</span>
          {EXAMPLES.map(({ label, css: rule }) => (
            <button key={label} type="button" onClick={() => set([css[part].trimEnd(), rule].filter(Boolean).join('\n\n'))} className="min-h-8 rounded-full border border-line px-3 text-[13px] text-ink-600 hover:border-brand-400 hover:text-brand-700">
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="mt-4 rounded-xl bg-soft px-3.5 py-3 text-[13px] text-ink-600">
        <p>
          The names of all colours and shapes are in the list of design values under Advanced Settings. If a rule makes the shop unusable, open it without your CSS: only you and your team can do that.
        </p>
        <Button size="sm" variant="ghost" icon={<ExternalLink size={15} />} href="/?plain=1" target="_blank" className="mt-1 -ml-3">
          Open the shop without own CSS
        </Button>
      </div>
    </Block>
  );
}
