'use client';

import { Star } from 'lucide-react';
import { useId, useState } from 'react';
import { cn } from '@/lib/cn';

const WORDS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** Rating picker for review forms: five radio buttons, so arrow keys work. */
export function StarInput({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const name = useId();
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <fieldset>
      <legend className="mb-1.5 text-[13px] font-semibold text-ink-900">{label}</legend>
      <div className="flex items-center" onMouseLeave={() => setHover(0)}>
        {WORDS.map((word, i) => (
          <label key={word} onMouseEnter={() => setHover(i + 1)} className="rounded-lg p-1.5 has-focus-visible:outline-2 has-focus-visible:outline-brand-500">
            <input type="radio" name={name} value={i + 1} checked={value === i + 1} onChange={() => onChange(i + 1)} className="sr-only" />
            <Star size={28} aria-hidden className={cn('transition-colors', i < shown ? 'fill-star text-star' : 'fill-line text-line')} />
            <span className="sr-only">
              {i + 1} {i ? 'stars' : 'star'}, {word}
            </span>
          </label>
        ))}
        {shown > 0 && (
          <span aria-hidden className="ml-2 text-sm font-medium text-ink-900">
            {WORDS[shown - 1]}
          </span>
        )}
      </div>
    </fieldset>
  );
}
