import { TriangleAlert, WandSparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

interface HardToReadProps {
  /** Words of the button that puts it right; without `onFix` there is only the warning. */
  fix?: string;
  onFix?: () => void;
  className?: string;
  children: ReactNode;
}

/** Colours the owner has chosen that visitors cannot read well, with the way out. */
export const HardToRead = ({ fix, onFix, className, children }: HardToReadProps) => (
  <div role="status" className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-amber-soft px-3.5 py-2.5 text-[13px] text-amber-ink', className)}>
    <TriangleAlert size={17} aria-hidden className="shrink-0" />
    <p className="min-w-0 flex-1 basis-52">{children}</p>
    {onFix && (
      <Button size="sm" variant="outline" icon={<WandSparkles size={15} />} onClick={onFix}>
        {fix}
      </Button>
    )}
  </div>
);
