import { ChevronRight, House } from 'lucide-react';
import Link from 'next/link';
import { Feature } from '@/components/providers/features';
import { cn } from '@/lib/cn';
import { breadcrumbLd } from '@/lib/json-ld';
import { JsonLd } from './json-ld';

interface BreadcrumbsProps {
  /** Without Home. The last one is the current page. */
  items: { name: string; url: string }[];
  className?: string;
}

/** Trail plus its BreadcrumbList structured data. */
export function Breadcrumbs({ items, className }: BreadcrumbsProps) {
  return (
    <>
      <JsonLd data={breadcrumbLd(items)} />
      <Feature name="breadcrumbs">
        <nav aria-label="Breadcrumb" className={cn('scrollbar-none overflow-x-auto text-[13px]', className)}>
          <ol className="flex items-center gap-1.5 whitespace-nowrap">
            <li>
              <Link href="/" className="flex items-center gap-1.5 text-ink-500 hover:text-brand-700">
                <House size={15} aria-hidden />
                Home
              </Link>
            </li>
            {items.map((item, i) => (
              <li key={item.url} className="flex items-center gap-1.5">
                <ChevronRight size={14} aria-hidden className="text-ink-500/60" />
                {i === items.length - 1 ? (
                  <span aria-current="page" className="font-medium text-ink-900">
                    {item.name}
                  </span>
                ) : (
                  <Link href={item.url} className="text-ink-500 hover:text-brand-700">
                    {item.name}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </nav>
      </Feature>
    </>
  );
}
