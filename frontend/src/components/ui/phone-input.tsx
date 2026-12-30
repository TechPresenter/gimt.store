'use client';

import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';
import { codeOf, countryName, digitsOf, findCountries, HOME, joinPhone, parsePhone, readCode, splitPhone, type Country } from '@/lib/phone';
import { NotOfField } from './field';
import { Flag } from './flag';
import { Input } from './input';
import { Popover } from './popover';

function CountryList({ chosen, onPick }: { chosen: Country; onPick: (country: Country) => void }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(chosen);
  const found = useMemo(() => findCountries(query), [query]);
  const current = found.includes(active) ? active : found[0];

  function show(country: Country | undefined, place: 'center' | 'nearest') {
    const row = document.getElementById(`${id}-${country}`);
    if (!row || !list.current) return;
    const { scrollTop, clientHeight } = list.current;
    const { offsetTop: top, offsetHeight: height } = row;
    if (place === 'center') list.current.scrollTop = top - (clientHeight - height) / 2;
    else list.current.scrollTop = Math.min(Math.max(scrollTop, top + height - clientHeight + 6), top - 6);
  }
  useEffect(() => {
    // On a touch screen the keyboard would cover the list, so it waits for a tap on the search box.
    const target = matchMedia('(pointer: fine)').matches ? box.current?.querySelector('input') : box.current;
    target?.focus({ preventScroll: true });
    show(chosen, 'center');
  }, []);

  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6 }[e.key];
    if (step && current) {
      e.preventDefault();
      const next = found[Math.min(Math.max(found.indexOf(current) + step, 0), found.length - 1)]!;
      setActive(next);
      show(next, 'nearest');
    } else if (e.key === 'Enter') {
      // Never sends the form around it.
      e.preventDefault();
      if (current) onPick(current);
    }
  }

  return (
    <div ref={box} tabIndex={-1} onKeyDown={onKeyDown} className="outline-none">
      <div className="border-b border-line p-2">
        <Input
          type="text"
          role="combobox"
          aria-label="Search country or code"
          aria-expanded
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={current && `${id}-${current}`}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search country or code"
          leading={<Search size={16} />}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (list.current) list.current.scrollTop = 0;
          }}
        />
      </div>
      <ul ref={list} id={`${id}-list`} role="listbox" aria-label="Countries" className="relative h-60 overflow-y-auto overscroll-contain p-1.5">
        {found.map((country) => (
          <li
            key={country}
            id={`${id}-${country}`}
            role="option"
            aria-selected={country === chosen}
            onClick={() => onPick(country)}
            className={cn('flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm font-medium text-ink-900 hover:bg-brand-50', country === current && 'bg-brand-50 text-brand-700')}
          >
            <Flag country={country} />
            <span className="min-w-0 flex-1 py-1 leading-snug">{countryName(country)}</span>
            {country === chosen && <Check size={16} aria-hidden className="shrink-0 text-brand-600" />}
            <span className="shrink-0 text-ink-500 tabular-nums">{codeOf(country)}</span>
          </li>
        ))}
        {!found.length && <li className="px-2.5 py-3 text-sm text-ink-500">No country found</li>}
      </ul>
    </div>
  );
}

interface PhoneInputProps extends Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type' | 'leading' | 'trailing' | 'style'> {
  /** "98765 43210" for India, "+44 7911 123456" for others. lib/phone.ts turns it into the form for sending. */
  value: string;
  onChange: (e: { target: { value: string } }) => void;
  /** The field also takes an e-mail address: the country goes away as soon as letters are typed. */
  orEmail?: boolean;
}

/** Text box for a mobile number with the flag and code of its country, India unless another is chosen. A pasted "+44…" chooses by itself. */
export function PhoneInput({ value, onChange, onBlur, orEmail = false, disabled, className, ...props }: PhoneInputProps) {
  const [picked, setPicked] = useState(() => splitPhone(value).country);
  const isEmail = (text: string) => orEmail && /[\p{L}@]/u.test(text);
  const isNumber = !isEmail(value);
  /** A code that is being typed in front of a number: "+9|9876543210" is not Iran yet. */
  const [draft, setDraft] = useState<{ text: string; value: string } | null>(null);
  const isDraft = draft?.value === value;
  const { country, text } = isDraft ? { country: picked, text: draft.text } : isNumber ? splitPhone(value, picked) : { country: picked, text: value };
  // The value was replaced from outside.
  if (country !== picked) setPicked(country);
  const field = useRef<HTMLDivElement>(null);
  const send = (next: string) => onChange({ target: { value: next } });

  function onType(typed: string, cursor: number | null) {
    setDraft(null);
    if (isEmail(typed)) return send(typed);
    const named = readCode(typed);
    if (cursor !== null && cursor < typed.length && /^\s*(\+|00)/.test(typed) && !readCode(typed.slice(0, cursor))) {
      // Until the cursor has passed the code, the number stays what it was.
      const before = joinPhone(country, typed.replace(/^\s*(\+|00)\s*/, ''));
      const next = !parsePhone(typed) && parsePhone(before) ? before : typed;
      setDraft({ text: typed, value: next });
      return send(next);
    }
    if (!named) return send(typed.trimStart().startsWith('+') ? typed : joinPhone(country, typed));
    const next = codeOf(named.country) === codeOf(country) ? country : named.country;
    setPicked(next);
    send(joinPhone(next, named.rest));
  }

  function onPick(next: Country) {
    setDraft(null);
    setPicked(next);
    if (text) send(joinPhone(next, text.replace(/^\s*\+/, '')));
    field.current?.querySelector<HTMLInputElement>(':scope > input')?.focus();
  }

  const code = codeOf(country);
  return (
    <div ref={field} className={cn('relative', className)} style={{ '--code': `${code.length}ch` } as CSSProperties}>
      {isNumber && (
        <Popover
          label={`Country: ${countryName(country)} (${code})`}
          iconOnly
          disabled={disabled}
          triggerClass="absolute inset-y-px left-px flex w-[calc(4.25rem+var(--code))] items-center gap-1.5 rounded-l-field border-r border-line pr-2 pl-3 text-base text-ink-900 hover:bg-brand-50 focus-visible:-outline-offset-2 disabled:pointer-events-none disabled:text-ink-500 md:text-sm"
          panelClass="w-80"
          trigger={
            <>
              <Flag country={country} />
              <span className="tabular-nums">{code}</span>
              <ChevronDown size={14} aria-hidden className="ml-auto shrink-0 text-ink-500" />
            </>
          }
        >
          {(close) => (
            <NotOfField>
              <CountryList
                chosen={country}
                onPick={(next) => {
                  close();
                  onPick(next);
                }}
              />
            </NotOfField>
          )}
        </Popover>
      )}
      <Input
        inputMode={orEmail ? undefined : 'tel'}
        autoComplete="tel"
        placeholder={`${digitsOf(country)} digits`}
        {...props}
        type={orEmail ? 'text' : 'tel'}
        disabled={disabled}
        // For lib/use-fields.ts, which reads what was typed before the scripts ran.
        data-code={isNumber && country !== HOME ? code : undefined}
        value={text}
        onChange={(e) => onType(e.target.value, e.target.selectionStart)}
        onBlur={(e) => {
          setDraft(null);
          onBlur?.(e);
        }}
        className={isNumber ? 'pl-[calc(4.9rem+var(--code))]' : undefined}
      />
    </div>
  );
}
