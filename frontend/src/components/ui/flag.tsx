import { cn } from '@/lib/cn';
import { COUNTRIES, HOME, type Country } from '@/lib/phone';

/** Flags in one row of public/images/flags.webp, see tools/phone-data.mjs. */
const COLUMNS = 16;

export const isCountry = (code: string): code is Country => (COUNTRIES as string[]).includes(code);

/** Windows has no flags among its emoji, so they are pictures. The one everybody sees at once is drawn here; the others are fetched when needed. */
export function Flag({ country, className }: { country: Country; className?: string }) {
  const look = cn('h-4.5 w-6 shrink-0 rounded-[3px] shadow-[0_0_0_1px_rgb(0_0_0/0.12)]', className);
  if (country === HOME) {
    return (
      <svg viewBox="0 0 24 18" aria-hidden className={look}>
        <path fill="#fff" d="M0 0h24v18H0z" />
        <path fill="#f93" d="M0 0h24v6H0z" />
        <path fill="#138808" d="M0 12h24v6H0z" />
        <g fill="none" stroke="#000080">
          <circle cx="12" cy="9" r="2.4" strokeWidth=".4" />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M12 6.6v4.8" strokeWidth=".14" transform={`rotate(${i * 15} 12 9)`} />
          ))}
        </g>
        <circle cx="12" cy="9" r=".5" fill="#000080" />
      </svg>
    );
  }
  const at = COUNTRIES.indexOf(country);
  return <span aria-hidden className={cn(look, 'inline-block bg-soft bg-[url(/images/flags.webp)] bg-size-[24rem_auto]')} style={{ backgroundPosition: `${(at % COLUMNS) * -1.5}rem ${Math.floor(at / COLUMNS) * -1.125}rem` }} />;
}
