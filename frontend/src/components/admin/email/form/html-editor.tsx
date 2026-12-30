'use client';

import { Bold, Italic, Link2, Link2Off, List, ListOrdered, RemoveFormatting } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Field, useFieldProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { cleanMailHtml } from '@/lib/admin/email/mail-html';
import { cn } from '@/lib/cn';
import { useMailForm } from './context';
import { MailLink } from './link-field';
import { VariableMenu } from './variable-menu';

const BLOCKS = { p: 'Text', h2: 'Large heading', h3: 'Heading', h4: 'Small heading' };
const START = { block: 'p', bold: false, italic: false, link: '' };

/** execCommand is old but the only built-in way to edit rich text with a working undo history. */
const command = (name: string, value?: string) => document.execCommand(name, false, value);
const escape = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');

interface MailHtmlFieldProps {
  label: string;
  value: string;
  onChange: (html: string) => void;
  help?: string;
  error?: string;
}

export const MailHtmlField = ({ label, help, error, ...editor }: MailHtmlFieldProps) => (
  <Field label={label} hint={help} error={error}>
    <MailHtmlEditor {...editor} label={label} />
  </Field>
);

/** Rich text with exactly what every mail program shows: headings, bold, italic, links and lists. */
function MailHtmlEditor({ value, onChange, label }: Pick<MailHtmlFieldProps, 'value' | 'onChange' | 'label'>) {
  const { disabled } = useMailForm();
  const editor = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const range = useRef<Range | null>(null);
  const [state, setState] = useState(START);
  const [link, setLink] = useState<{ url: string; hasText: boolean } | null>(null);
  const field = useFieldProps({});

  // The browser owns the content while someone types; it is only replaced when the value comes from outside.
  useEffect(() => {
    if (!editor.current || shown.current === value) return;
    editor.current.innerHTML = cleanMailHtml(value);
    shown.current = value;
    range.current = null;
  }, [value]);

  useEffect(() => {
    const onSelect = () => {
      const selection = getSelection();
      const node = selection?.anchorNode;
      if (!node || !editor.current?.contains(node) || !selection.rangeCount) return;
      range.current = selection.getRangeAt(0).cloneRange();
      const parent = node instanceof Element ? node : node.parentElement;
      setState({
        block: parent?.closest('h2, h3, h4')?.localName ?? 'p',
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        link: parent?.closest('a')?.getAttribute('href') ?? '',
      });
    };
    document.addEventListener('selectionchange', onSelect);
    return () => document.removeEventListener('selectionchange', onSelect);
  }, []);

  function emit() {
    const next = cleanMailHtml(editor.current?.innerHTML ?? '');
    if (next === shown.current) return;
    shown.current = next;
    onChange(next);
  }

  /** Puts the cursor back where it was before a menu or dialog took the focus. */
  function run(action: () => void) {
    const el = editor.current;
    if (!el) return;
    el.focus();
    const selection = getSelection();
    if (selection && range.current) {
      selection.removeAllRanges();
      selection.addRange(range.current);
    } else if (selection) {
      selection.selectAllChildren(el);
      selection.collapseToEnd();
    }
    command('styleWithCSS', 'false');
    action();
    emit();
  }

  const tool = (name: string, icon: ReactNode, action: () => void, active?: boolean) => (
    <button type="button" title={name} aria-label={name} aria-pressed={active} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={action} className={cn('flex size-8 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-40', active ? 'bg-brand-100 text-brand-800' : 'text-ink-900 hover:bg-brand-50 hover:text-brand-700')}>
      {icon}
    </button>
  );

  return (
    <div className={cn('overflow-clip rounded-lg border border-line bg-surface focus-within:border-brand-500 focus-within:outline-2 focus-within:outline-brand-500/25', field['aria-invalid'] && 'border-rose')}>
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 border-b border-line bg-soft px-1 py-1">
        <select aria-label="Kind of paragraph" value={state.block} disabled={disabled} onChange={(e) => run(() => command('formatBlock', `<${e.target.value}>`))} className="h-8 rounded-md border border-line bg-surface px-1.5 text-xs font-medium text-ink-900 disabled:opacity-40">
          {Object.entries(BLOCKS).map(([tag, name]) => (
            <option key={tag} value={tag}>
              {name}
            </option>
          ))}
        </select>
        {tool('Bold', <Bold size={16} />, () => run(() => command('bold')), state.bold)}
        {tool('Italic', <Italic size={16} />, () => run(() => command('italic')), state.italic)}
        {tool(state.link ? 'Change link' : 'Link', <Link2 size={16} />, () => setLink({ url: state.link, hasText: !!state.link || range.current?.collapsed === false }), !!state.link)}
        {state.link && tool('Remove link', <Link2Off size={16} />, () => run(() => { selectLink(); command('unlink'); }))}
        {tool('Bulleted list', <List size={16} />, () => run(() => command('insertUnorderedList')))}
        {tool('Numbered list', <ListOrdered size={16} />, () => run(() => command('insertOrderedList')))}
        {tool('Clear formatting', <RemoveFormatting size={16} />, () => run(() => { command('removeFormat'); command('unlink'); command('formatBlock', '<p>'); }))}
        <VariableMenu isWide label={label} onPick={(token) => run(() => command('insertText', token))} />
      </div>
      <div
        ref={editor}
        id={field.id}
        role="textbox"
        aria-multiline
        aria-label={label}
        aria-invalid={field['aria-invalid']}
        aria-describedby={field['aria-describedby']}
        contentEditable={!disabled}
        suppressContentEditableWarning
        onFocus={() => command('defaultParagraphSeparator', 'p')}
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => {
          e.preventDefault();
          const rich = e.clipboardData.getData('text/html');
          if (rich) command('insertHTML', cleanMailHtml(rich));
          else command('insertText', e.clipboardData.getData('text/plain'));
        }}
        className="prose max-h-96 min-h-32 overflow-y-auto px-3 py-2.5 text-[14px] leading-6 text-ink-900 outline-none"
      />
      <Modal open={!!link} onClose={() => setLink(null)} title={link?.url ? 'Change link' : 'Add link'} size="sm">
        {link && (
          <LinkForm
            {...link}
            onSave={(url, text) => {
              setLink(null);
              // The dialog gives the focus back when it has closed.
              setTimeout(() => run(() => {
                if (link.url) selectLink();
                if (text) command('insertHTML', `<a href="${escape(url)}">${escape(text)}</a>`);
                else command('createLink', url);
              }), 60);
            }}
          />
        )}
      </Modal>
    </div>
  );
}

/** Widens the cursor to the whole link it stands in. */
function selectLink() {
  const selection = getSelection();
  const node = selection?.anchorNode;
  const link = (node instanceof Element ? node : node?.parentElement)?.closest('a');
  if (link) selection?.selectAllChildren(link);
}

function LinkForm({ url, hasText, onSave }: { url: string; hasText: boolean; onSave: (url: string, text: string) => void }) {
  const [href, setHref] = useState<string | null>(url || null);
  const [text, setText] = useState('');
  const isPhone = !!href?.startsWith('tel:');
  return (
    <div className="grid gap-4">
      <Field label="Leads to" error={isPhone ? 'Phone numbers can be linked from a button only. In a text, phones recognise them by themselves.' : null}>
        <MailLink label="Leads to" value={href} onChange={setHref} />
      </Field>
      {!hasText && (
        <Field label="Words to click on">
          <Input value={text} placeholder="our offers" onChange={(e) => setText(e.target.value)} />
        </Field>
      )}
      <Button disabled={!href || isPhone || (!hasText && !text.trim())} onClick={() => href && onSave(href, hasText ? '' : text.trim())}>
        Save link
      </Button>
    </div>
  );
}
