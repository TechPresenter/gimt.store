import { CircleCheck, CircleDashed } from 'lucide-react';
import { readable } from '../shared';

interface Texts {
  path: string;
  title: string;
  description: string;
  text: string;
}

const words = (text: string) => text.toLowerCase().normalize('NFC').split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

/** All words of the keyword in any order, "book" also for "books": Google matches them the same way. */
function has(text: string, keyword: string): boolean {
  const found = words(text);
  return words(keyword).every((word) => found.some((other) => other === word || (word.length > 3 && other.startsWith(word)) || (other.length > 3 && word.startsWith(other) && word.length - other.length < 3)));
}

/** Is the page about what people type? There is no rule how often a word has to appear, so nothing is counted. */
export function KeywordChecks({ keyword, path, title, description, text }: Texts & { keyword: string }) {
  if (!words(keyword).length) return <p className="text-[13px]">Enter the words that people would type to find this page. You then see whether they appear in the important places. Google does not see this field.</p>;
  const checks = [
    { ok: has(title, keyword), good: 'The title contains it', advice: 'Add it to the title, best near the start' },
    { ok: has(description, keyword), good: 'The description contains it', advice: 'Mention it in the description: Google prints it in bold' },
    { ok: has(text, keyword), good: 'The text of the page contains it', advice: 'Mention it in the text of the page, in a normal sentence' },
    { ok: has(readable(path).replaceAll('-', ' '), keyword), good: 'The address contains it', advice: 'It is not in the address. That is fine: do not change an address only for this' },
  ];
  return (
    <ul className="grid gap-1.5 text-[13px]">
      {checks.map(({ ok, good, advice }) => (
        <li key={good} className="flex gap-2">
          {ok ? <CircleCheck size={16} aria-label="Good" className="mt-px shrink-0 text-mint" /> : <CircleDashed size={16} aria-label="Advice" className="mt-px shrink-0 text-amber-ink" />}
          {ok ? good : advice}
        </li>
      ))}
    </ul>
  );
}
