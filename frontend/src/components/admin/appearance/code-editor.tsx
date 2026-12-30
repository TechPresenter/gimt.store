'use client';

import { CircleAlert } from 'lucide-react';
import { useId, useMemo, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface CodeEditorProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  language: 'css' | 'js';
  /** "Line 12: …" marks its line. */
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Lines that are always visible. */
  rows?: number;
}

const TEXT = 'px-3 py-2.5 font-mono text-[13px] leading-5 whitespace-pre [tab-size:2]';

/** Text box for code with line numbers, colours and a mark at the wrong line. Tab leaves it, as everywhere; Enter keeps the indent. */
export function CodeEditor({ label, value, onChange, language, error, placeholder, disabled, rows = 14 }: CodeEditorProps) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const [, line, message] = /^Line (\d+): (.*)$/s.exec(error ?? '') ?? [];
  const wrong = Number(line ?? 0);
  const lines = value.split('\n').length;
  const painted = useMemo(() => paint(value, language), [value, language]);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.ctrlKey || event.metaKey) return;
    const { selectionStart: at } = event.currentTarget;
    const start = value.lastIndexOf('\n', at - 1) + 1;
    const indent = (/^[ \t]*/.exec(value.slice(start, at))?.[0] ?? '') + (/[{([]\s*$/.test(value.slice(start, at)) ? '  ' : '');
    if (!indent) return;
    event.preventDefault();
    // Keeps the browser's own undo.
    document.execCommand('insertText', false, `\n${indent}`);
  }
  function goToError() {
    const at = value.split('\n').slice(0, wrong - 1).join('\n').length + (wrong > 1 ? 1 : 0);
    area.current?.focus();
    area.current?.setSelectionRange(at, at + (value.split('\n')[wrong - 1]?.length ?? 0));
  }
  return (
    <div>
      <div className={cn('flex max-h-[32rem] overflow-auto rounded-xl border bg-[#16132b] text-[#e6e3f5] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-500', error ? 'border-rose' : 'border-[#2b2547]')} style={{ minHeight: `${rows * 1.25 + 1.25}rem` }}>
        <ol aria-hidden className="sticky left-0 z-10 shrink-0 border-r border-[#2b2547] bg-[#16132b] py-2.5 text-right font-mono text-xs leading-5 text-[#8a83b0] tabular-nums select-none">
          {Array.from({ length: Math.max(lines, rows) }, (_, i) => (
            <li key={i} className={cn('min-w-10 px-2.5', i + 1 === wrong && 'bg-[#be123c] font-bold text-white', i >= lines && 'opacity-35')}>
              {i + 1}
            </li>
          ))}
        </ol>
        <div className="relative min-w-max flex-1">
          <pre aria-hidden className={cn(TEXT, 'min-w-max')}>
            {painted}
            {'\n'}
          </pre>
          {wrong > 0 && <span aria-hidden className="pointer-events-none absolute inset-x-0 h-5 bg-[#f43f5e]/20" style={{ top: `${(wrong - 1) * 1.25 + 0.625}rem` }} />}
          <textarea
            ref={area}
            aria-label={label}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            value={value}
            placeholder={placeholder}
            disabled={disabled}
            spellCheck={false}
            autoCapitalize="none"
            autoComplete="off"
            wrap="off"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            className={cn(TEXT, 'absolute inset-0 size-full resize-none overflow-hidden bg-transparent text-transparent caret-white outline-none selection:bg-[#7c3aed]/60 selection:text-white placeholder:text-[#8a83b0]')}
          />
        </div>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2 flex items-start gap-2 rounded-lg bg-rose-soft px-3 py-2 text-[13px] text-rose-ink">
          <CircleAlert size={16} aria-hidden className="mt-0.5 shrink-0" />
          {wrong ? (
            <span>
              <button type="button" onClick={goToError} className="font-bold underline underline-offset-2">
                Line {wrong}
              </button>
              : {message}
            </span>
          ) : (
            error
          )}
        </p>
      )}
    </div>
  );
}

const COLORS = { comment: '#8a83b0', text: '#a5e8b5', at: '#f0abfc', name: '#93c5fd', number: '#fdba74', key: '#c4b5fd' };
const CSS_PARTS = /(?<comment>\/\*[\s\S]*?(?:\*\/|$))|(?<text>"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(?<at>@[\w-]+)|(?<name>--?[\w-]+(?=\s*:)|\b[a-z-]+(?=\s*:[^{};]*[;}\n]))|(?<number>#[\da-f]{3,8}\b|\b\d*\.?\d+(?:px|rem|em|%|s|ms|vh|vw|deg|fr)?)|(?<key>!important|\bvar(?=\())/gi;
const JS_PARTS = /(?<comment>\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\n]*)|(?<text>"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?|`(?:[^`\\]|\\.)*`?)|(?<key>\b(?:const|let|var|function|return|if|else|for|while|new|typeof|async|await|try|catch|throw|class|true|false|null|undefined|window|document)\b)|(?<number>\b\d+(?:\.\d+)?\b)|(?<name>\b[\w$]+(?=\())/g;

/** Coloured pieces of the text; the same characters in the same places as in the text box above. */
function paint(text: string, language: 'css' | 'js'): ReactNode[] {
  const pieces: ReactNode[] = [];
  let at = 0;
  for (const match of text.matchAll(language === 'css' ? CSS_PARTS : JS_PARTS)) {
    const kind = Object.keys(COLORS).find((name) => match.groups?.[name] !== undefined) as keyof typeof COLORS | undefined;
    if (!kind) continue;
    pieces.push(text.slice(at, match.index), <span key={match.index} style={{ color: COLORS[kind] }}>{match[0]}</span>);
    at = match.index + match[0].length;
  }
  return [...pieces, text.slice(at)];
}
