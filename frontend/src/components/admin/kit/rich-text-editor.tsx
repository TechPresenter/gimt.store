'use client';

import { Bold, CodeXml, ImagePlus, Italic, Link2, Link2Off, List, ListOrdered, Minus, Redo2, RemoveFormatting, Table2, TextQuote, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Field, useFieldProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { cleanHtml, isAllowedLink } from '@/lib/admin/html';
import { cn } from '@/lib/cn';
import { mediaUrl } from '@/lib/media';
import { MediaLibrary, type MediaFolder } from './media-library';

interface RichTextEditorProps {
  value: string | null;
  onChange(value: string | null): void;
  /** Folder for pictures uploaded from the toolbar. */
  folder?: MediaFolder;
  placeholder?: string;
  label?: string;
  minHeight?: string;
  disabled?: boolean;
}

const BLOCKS = [
  { value: 'p', label: 'Paragraph' },
  { value: 'h2', label: 'Heading 2' },
  { value: 'h3', label: 'Heading 3' },
  { value: 'h4', label: 'Heading 4' },
  { value: 'blockquote', label: 'Quote' },
];
const TABLE = `<table><thead><tr>${'<th>Heading</th>'.repeat(3)}</tr></thead><tbody>${`<tr>${'<td>Text</td>'.repeat(3)}</tr>`.repeat(2)}</tbody></table><p><br></p>`;

/** execCommand is old but the only built-in way to edit rich text with a working undo history. */
const command = (name: string, value?: string) => document.execCommand(name, false, value);

/** Editor for descriptions, pages and articles. Produces only the tags the server keeps, with an HTML view for experts. */
export function RichTextEditor({ value, onChange, folder = 'pages', placeholder = 'Write here…', label, minHeight = '14rem', disabled }: RichTextEditorProps) {
  const editor = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  const range = useRef<Range | null>(null);
  const [asHtml, setAsHtml] = useState(false);
  const [state, setState] = useState({ block: 'p', bold: false, italic: false, link: '' });
  const [dialog, setDialog] = useState<'link' | 'image' | null>(null);
  const field = useFieldProps({});
  const html = value ?? '';
  const [name, setName] = useState(label ?? 'Text editor');

  // A <label> only names real form controls, so the editor takes over the text of its field.
  useEffect(() => {
    const own = document.querySelector(`label[for="${field.id}"]`)?.firstChild?.textContent;
    if (own && !label) setName(own);
  }, [field.id, label]);

  // The browser owns the content while someone types; it is only replaced when the value comes from outside.
  useEffect(() => {
    if (asHtml || !editor.current || shown.current === html) return;
    editor.current.innerHTML = cleanHtml(html);
    shown.current = html;
  }, [html, asHtml]);

  useEffect(() => {
    if (asHtml) return;
    const onSelect = () => {
      const selection = getSelection();
      const node = selection?.anchorNode;
      if (!node || !editor.current?.contains(node) || !selection.rangeCount) return;
      range.current = selection.getRangeAt(0).cloneRange();
      const parent = node instanceof Element ? node : node.parentElement;
      setState({
        block: parent?.closest('blockquote, h2, h3, h4')?.localName ?? 'p',
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        link: parent?.closest('a')?.getAttribute('href') ?? '',
      });
    };
    document.addEventListener('selectionchange', onSelect);
    return () => document.removeEventListener('selectionchange', onSelect);
  }, [asHtml]);

  function emit() {
    const next = cleanHtml(editor.current?.innerHTML ?? '');
    shown.current = next;
    onChange(next || null);
  }

  /** Puts the cursor back where it was before a menu or dialog took the focus. */
  function run(action: () => void) {
    editor.current?.focus();
    const selection = getSelection();
    if (range.current && selection) {
      selection.removeAllRanges();
      selection.addRange(range.current);
    }
    command('styleWithCSS', 'false');
    action();
    emit();
  }

  function setBlock(block: string) {
    run(() => {
      if (state.block === 'blockquote') command('outdent');
      command('formatBlock', `<${block}>`);
    });
  }

  const tool = (name: string, icon: ReactNode, action: () => void, active?: boolean) => (
    <button key={name} type="button" title={name} aria-label={name} aria-pressed={active} disabled={disabled || asHtml} onMouseDown={(e) => e.preventDefault()} onClick={action} className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-40', active ? 'bg-brand-100 text-brand-800' : 'text-ink-900 hover:bg-brand-50 hover:text-brand-700')}>
      {icon}
    </button>
  );
  const divider = <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-line" />;

  return (
    <div className={cn('overflow-clip rounded-[10px] border border-line bg-surface focus-within:border-brand-500 focus-within:outline-2 focus-within:outline-brand-500/25', field['aria-invalid'] && 'border-rose')}>
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 border-b border-line bg-soft px-1.5 py-1">
        <select aria-label="Text style" value={state.block} disabled={disabled || asHtml} onChange={(e) => setBlock(e.target.value)} className="mr-1 h-9 rounded-lg border border-line bg-surface px-2 text-[13px] font-medium text-ink-900 disabled:opacity-40">
          {BLOCKS.map((block) => (
            <option key={block.value} value={block.value}>
              {block.label}
            </option>
          ))}
        </select>
        {tool('Bold', <Bold size={17} />, () => run(() => command('bold')), state.bold)}
        {tool('Italic', <Italic size={17} />, () => run(() => command('italic')), state.italic)}
        {tool('Link', <Link2 size={17} />, () => setDialog('link'), !!state.link)}
        {state.link && tool('Remove link', <Link2Off size={17} />, () => run(() => { selectLink(); command('unlink'); }))}
        {divider}
        {tool('Bulleted list', <List size={17} />, () => run(() => command('insertUnorderedList')))}
        {tool('Numbered list', <ListOrdered size={17} />, () => run(() => command('insertOrderedList')))}
        {tool('Quote', <TextQuote size={17} />, () => setBlock(state.block === 'blockquote' ? 'p' : 'blockquote'), state.block === 'blockquote')}
        {divider}
        {tool('Picture', <ImagePlus size={17} />, () => setDialog('image'))}
        {tool('Table', <Table2 size={17} />, () => run(() => command('insertHTML', TABLE)))}
        {tool('Divider line', <Minus size={17} />, () => run(() => command('insertHorizontalRule')))}
        {tool('Clear formatting', <RemoveFormatting size={17} />, () => run(() => { command('removeFormat'); command('unlink'); command('formatBlock', '<p>'); }))}
        {divider}
        {tool('Undo', <Undo2 size={17} />, () => run(() => command('undo')))}
        {tool('Redo', <Redo2 size={17} />, () => run(() => command('redo')))}
        <button
          type="button"
          aria-pressed={asHtml}
          onClick={() => {
            if (asHtml) onChange(cleanHtml(html) || null);
            shown.current = null;
            setAsHtml(!asHtml);
            setState({ block: 'p', bold: false, italic: false, link: '' });
          }}
          className={cn('ml-auto flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold', asHtml ? 'bg-brand-100 text-brand-800' : 'text-ink-600 hover:bg-brand-50 hover:text-brand-700')}
        >
          <CodeXml size={17} aria-hidden /> HTML
        </button>
      </div>
      {asHtml ? (
        <textarea {...field} aria-label={`${name}, HTML source`} value={html} disabled={disabled} spellCheck={false} onChange={(e) => onChange(e.target.value || null)} style={{ minHeight }} className="block w-full resize-y px-3.5 py-3 font-mono text-[13px] leading-6 text-ink-900 outline-none" />
      ) : (
        <div className="relative">
          {!html && <p aria-hidden className="pointer-events-none absolute top-3 left-3.5 text-[0.9375rem] leading-7 text-ink-500/75">{placeholder}</p>}
          <div
            ref={editor}
            id={field.id}
            role="textbox"
            aria-multiline
            aria-label={name}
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
              if (rich) command('insertHTML', cleanHtml(rich));
              else command('insertText', e.clipboardData.getData('text/plain'));
            }}
            style={{ minHeight }}
            className="prose max-h-[70vh] overflow-y-auto px-3.5 py-3 text-ink-900 outline-none"
          />
        </div>
      )}
      <LinkDialog
        open={dialog === 'link'}
        current={state.link}
        hasText={!range.current?.collapsed || !!state.link}
        onClose={() => setDialog(null)}
        onSave={(href, text) => {
          setDialog(null);
          run(() => {
            if (state.link) selectLink();
            if (text) command('insertHTML', `<a href="${href.replaceAll('"', '%22')}">${text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</a>`);
            else command('createLink', href);
          });
        }}
      />
      <MediaLibrary
        open={dialog === 'image'}
        onClose={() => setDialog(null)}
        folder={folder}
        onPick={([item]) => item && setTimeout(() => run(() => command('insertHTML', `<img src="${mediaUrl(item.path)}" alt="${(item.alt ?? '').replaceAll('"', '&quot;')}">`)), 0)}
      />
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

interface LinkDialogProps {
  open: boolean;
  current: string;
  /** false = nothing is selected, so the dialog asks for the text too. */
  hasText: boolean;
  onClose: () => void;
  onSave: (href: string, text: string) => void;
}

function LinkDialog(props: LinkDialogProps) {
  return (
    <Modal open={props.open} onClose={props.onClose} title={props.current ? 'Change link' : 'Add link'} size="sm">
      <LinkForm {...props} />
    </Modal>
  );
}

function LinkForm({ current, hasText, onSave }: LinkDialogProps) {
  const [href, setHref] = useState(current);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  function save() {
    const typed = href.trim();
    // "example.com/page" is meant as a website, "/offers" as a page of the store.
    const url = /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(typed) ? `https://${typed}` : typed;
    if (!isAllowedLink(url)) return setProblem('Enter a web address, or a store page such as /offers.');
    onSave(url, hasText ? '' : text.trim() || url);
  }
  // A <form> here would be nested in the form around the editor, so Enter is handled by hand.
  const onEnter = (e: { key: string; preventDefault: () => void }) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    save();
  };

  return (
    <div className="grid gap-4">
      <Field label="Address" error={problem} hint="A full web address, or a store page such as /offers">
        <Input data-autofocus value={href} onChange={(e) => setHref(e.target.value)} onKeyDown={onEnter} />
      </Field>
      {!hasText && (
        <Field label="Text to show">
          <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onEnter} />
        </Field>
      )}
      <Button onClick={save}>Save link</Button>
    </div>
  );
}
