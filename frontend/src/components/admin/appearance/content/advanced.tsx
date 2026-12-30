'use client';

import { ClipboardCopy, Download, FileJson, History, KeyRound, RotateCcw, ScrollText, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { tokensOf } from '@/lib/admin/appearance/tokens';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { DesignPart } from '@/types/design';
import { VersionList } from '../../design/dialogs/history-dialog';
import { RESET_PARTS } from '../../design/dialogs/reset-dialog';
import { useDesignActions } from '../../design/use-design-actions';
import { useStudio } from '../../design/studio-ui';
import { useConfirm } from '../../kit/confirm';
import { Block, Blocks, WIDE } from '../block';
import { download, readJson } from '../transfer';

export const AdvancedTab = () => (
  <Blocks>
    <Versions />
    <div className="grid gap-3.5">
      <Transfer />
      <Reset />
      <Rights />
    </div>
    <Tokens />
  </Blocks>
);

const Versions = () => (
  <Block id="versions" Icon={History} title="Earlier versions" text="Every published design is kept. Look at one, or bring it back into your draft.">
    <div className="max-h-[34rem] overflow-y-auto overscroll-contain">
      <VersionList />
    </div>
  </Block>
);

/** The whole design as a file: a copy to keep, or to take to another shop. */
function Transfer() {
  const editor = useEditor();
  const toast = useToast();
  const confirm = useConfirm();
  const { autosave } = useStudio();
  const { importDesign } = useDesignActions();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onExport() {
    setBusy(true);
    try {
      if (editor.canEdit) await autosave.save();
      download(`gimt-design-${new Date().toISOString().slice(0, 10)}`, await adminApi.get('/design/export'));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  async function onImport(picked: File) {
    try {
      const design = await readJson<object>(picked);
      const yes = await confirm({
        title: 'Use this design as your draft?',
        text: `The design in “${picked.name}” takes the place of your draft: theme, header, footer, homepage, pages and popups. Visitors see it when you publish, and the undo arrow brings your present draft back.`,
        confirmLabel: 'Use it as my draft',
        danger: true,
        run: () => importDesign(design),
      });
      if (yes) toast.success('The design is in your draft.', { label: 'Undo', onClick: () => editor.undo() });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <Block id="transfer" Icon={FileJson} title="Export and import" text="The whole design in one file, as a copy to keep or for another shop">
      <input
        ref={file}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = '';
          if (picked) void onImport(picked);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" icon={<Download size={16} />} loading={busy} onClick={() => void onExport()}>
          Download the draft
        </Button>
        {editor.canEdit && (
          <Button size="sm" variant="outline" icon={<Upload size={16} />} onClick={() => file.current?.click()}>
            Import a design
          </Button>
        )}
      </div>
      <p className="mt-2.5 text-[13px] text-ink-500">Pictures stay in the media library: the file holds only their addresses.</p>
    </Block>
  );
}

function Reset() {
  const editor = useEditor();
  const { open } = useStudio();
  if (!editor.canEdit) return null;
  return (
    <Block id="reset" Icon={RotateCcw} title="Back to the original design" text="One part, or everything. Only the draft changes until you publish.">
      <ul className="grid gap-1.5 @xl:grid-cols-2">
        {RESET_PARTS.map(({ value, title }) => (
          <li key={value}>
            <button type="button" onClick={() => open({ kind: 'reset', part: value satisfies DesignPart })} className={cn('flex min-h-10 w-full items-center gap-2 rounded-lg border px-3 text-left text-[13px] font-semibold transition-colors', value === 'all' ? 'border-rose/40 text-rose hover:bg-rose-soft' : 'border-line text-ink-900 hover:border-brand-300 hover:text-brand-700')}>
              <RotateCcw size={15} aria-hidden className="shrink-0" /> {title}
            </button>
          </li>
        ))}
      </ul>
    </Block>
  );
}

const RIGHTS: [what: string, who: string][] = [
  ['Change and publish the design', 'Super Admin, Manager'],
  ['Look at the design', 'Catalogue'],
  ['Switch functions on and off', 'Super Admin, Manager'],
  ['Maintenance mode, custom scripts, look of the admin panel', 'Super Admin'],
];

const Rights = () => (
  <Block
    Icon={KeyRound}
    title="Who may do what"
    text="Roles are given to people under Staff"
    action={
      <Button size="sm" variant="ghost" href="/admin/staff">
        Staff
      </Button>
    }
  >
    <dl className="grid gap-2.5 text-[13px]">
      {RIGHTS.map(([what, who]) => (
        <div key={what} className="flex items-baseline justify-between gap-4">
          <dt className="min-w-0 text-ink-600">{what}</dt>
          <dd className="shrink-0 text-right font-semibold text-ink-900">{who}</dd>
        </div>
      ))}
    </dl>
  </Block>
);

/** Every value the style sheet of the shop gets from this design. */
function Tokens() {
  const toast = useToast();
  const theme = useEditorState((state) => state.doc.theme);
  const groups = useMemo(() => tokensOf(theme), [theme]);

  async function copyAll(kind: 'json' | 'css') {
    const tokens = groups.flatMap((group) => group.tokens);
    const text = kind === 'json' ? JSON.stringify(Object.fromEntries(tokens.map(({ name, value }) => [name, value])), null, 2) : `:root {\n${tokens.map(({ name, value }) => `  ${name}: ${value};`).join('\n')}\n}\n`;
    await navigator.clipboard.writeText(text);
    toast.success('Copied.');
  }
  async function copy(name: string) {
    await navigator.clipboard.writeText(`var(${name})`);
    toast.success(`Copied: var(${name})`);
  }
  return (
    <Block
      id="tokens"
      Icon={ScrollText}
      title="Design values"
      text="The names your own CSS can use, with their present values. Click a name to copy it."
      className={WIDE}
      action={
        <>
          <Button size="sm" variant="ghost" icon={<ClipboardCopy size={15} />} onClick={() => void copyAll('css')}>
            CSS
          </Button>
          <Button size="sm" variant="ghost" icon={<ClipboardCopy size={15} />} onClick={() => void copyAll('json')}>
            JSON
          </Button>
        </>
      }
    >
      <div className="grid gap-x-8 gap-y-5 @3xl:grid-cols-2">
        {groups.map(({ title, tokens }) => (
          <table key={title} className="w-full table-fixed self-start text-left text-[13px]">
            <caption className="pb-1.5 text-left text-[13px] font-semibold text-ink-900">{title}</caption>
            <thead className="sr-only">
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Value</th>
              </tr>
            </thead>
            <tbody>
              {tokens.map(({ name, use, value }) => (
                <tr key={name} className="border-t border-line">
                  <th scope="row" className="py-1.5 pr-2 font-normal">
                    <button type="button" onClick={() => void copy(name)} title={`Copy var(${name})`} className="block max-w-full truncate font-mono text-xs text-brand-700 hover:underline">
                      {name}
                    </button>
                    <span className="block truncate text-xs text-ink-500">{use}</span>
                  </th>
                  <td className="w-32 py-1.5 align-middle text-xs text-ink-900 tabular-nums">
                    <span className="flex items-center gap-1.5">
                      {value.startsWith('#') && <span aria-hidden className="size-4.5 shrink-0 rounded-md inset-ring inset-ring-ink-900/15" style={{ backgroundColor: value }} />}
                      <span className="truncate">{value}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </Block>
  );
}
