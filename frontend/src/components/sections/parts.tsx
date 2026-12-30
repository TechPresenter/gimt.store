import type { ReactNode } from 'react';
import type { IconRef, LinkButton, SectionData, SectionSettings, SectionStyle, SectionType } from '@/types/design';
import { Button } from '@/components/ui/button';
import { IconOf } from '@/components/ui/icon';
import { CenteredHeading, SectionHeading, ViewAllLink } from '@/components/ui/section-heading';
import { cn } from '@/lib/cn';
import { isLive } from '@/lib/design/paint';
import { Tx } from '@/lib/i18n';

export interface SectionProps<T extends SectionType> {
  settings: SectionSettings[T];
  data: SectionData;
  align: SectionStyle['align'];
  /** Whether the section stands on a colour, gradient or picture of its own. */
  band: boolean;
  /** First section with a title: it holds the h1 of the page. */
  lead: boolean;
  /** The section reaches both edges of the window. */
  full: boolean;
}

/** Swipeable row with a peek of the next card on phones, a grid from `md`. Add the grid columns and gap. */
export const SNAP_ROW = 'scrollbar-none -mx-(--gutter,1rem) flex snap-x snap-mandatory scroll-px-(--gutter,1rem) overflow-x-auto px-(--gutter,1rem) py-1 -my-1 md:mx-0 md:my-0 md:grid md:overflow-visible md:p-0';

/** What is visible now, with its place in the document, which the editor needs to change it. */
export const liveItems = <T extends Parameters<typeof isLive>[0]>(items: T[]): { item: T; at: number }[] => items.map((item, at) => ({ item, at })).filter(({ item }) => isLive(item));

/** Lucide icons stand in a tinted circle, pictures stand alone: the heading sets their size unless `picture` does. */
export function headingIcon(icon: IconRef | null, size: number, picture?: number): ReactNode {
  if (!icon) return null;
  if (icon.startsWith('/')) return picture ? <IconOf icon={icon} size={picture} /> : icon;
  return (
    <span className="flex items-center justify-center rounded-full bg-[radial-gradient(circle_at_30%_25%,var(--p-efe3ff,#efe3ff),var(--p-c79cf5,#c79cf5))] text-brand-800" style={{ width: size, height: size }}>
      <IconOf icon={icon} size={Math.round(size * 0.58)} />
    </span>
  );
}

interface TitleProps {
  heading: { title: string; subtitle: string | null; icon: IconRef | null };
  align: 'left' | 'center';
  lead: boolean;
  viewAll?: LinkButton | null;
  className?: string;
  /** Beside a title on the left, below a centred one. */
  children?: ReactNode;
}

/** Title of a section with its icon, subtitle and "View all" link. */
export function Title({ heading: { title, subtitle, icon }, align, lead, viewAll, className, children }: TitleProps) {
  if (!title && !subtitle && !children) return null;
  const shared = {
    as: lead ? ('h1' as const) : ('h2' as const),
    title: <Tx field="settings.title">{title}</Tx>,
    subtitle: subtitle && <Tx field="settings.subtitle">{subtitle}</Tx>,
  };
  if (align === 'left') {
    return (
      <SectionHeading {...shared} icon={headingIcon(icon, 32)} viewAll={viewAll?.url} viewAllLabel={viewAll && <Tx field="settings.view_all.label">{viewAll.label}</Tx>} className={className}>
        {children}
      </SectionHeading>
    );
  }
  return (
    <div className={className}>
      <CenteredHeading {...shared} icon={headingIcon(icon, 38)} />
      {children && <div data-al className="mt-3 flex justify-center">{children}</div>}
      {viewAll && (
        <p data-al className="mt-1.5 text-center">
          <ViewAllLink href={viewAll.url}>
            <Tx field="settings.view_all.label">{viewAll.label}</Tx>
          </ViewAllLink>
        </p>
      )}
    </div>
  );
}

/** One or two buttons of a section, the first one strong. */
export function Ctas({ cta, cta2, band, center, className }: { cta: LinkButton | null; cta2?: LinkButton | null; band?: boolean; center?: boolean; className?: string }) {
  if (!cta && !cta2) return null;
  return (
    <div data-al className={cn('flex flex-wrap gap-3', center && 'justify-center', className)}>
      {cta && (
        <Button href={cta.url} size="lg" variant={band ? 'yellow' : 'primary'}>
          <Tx field="settings.cta.label">{cta.label}</Tx>
        </Button>
      )}
      {cta2 && (
        <Button href={cta2.url} size="lg" variant="outline">
          <Tx field="settings.cta2.label">{cta2.label}</Tx>
        </Button>
      )}
    </div>
  );
}
