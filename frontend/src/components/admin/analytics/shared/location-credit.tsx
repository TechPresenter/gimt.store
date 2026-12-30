import type { Credit } from '@/types/analytics';

/** The free files with places may be used when their owner is named and linked wherever places are shown: `credit` of the state or of the file. */
export const LocationCredit = ({ credit }: { credit: Credit | null | undefined }) =>
  credit && (
    <a href={credit.url} target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline underline-offset-2">
      {credit.text}
    </a>
  );
