import type { ReactNode } from 'react';
import type { HeaderDesign } from '@/types/design';
import { Feature } from '@/components/providers/features';
import { Backdrop } from '@/components/ui/backdrop';
import { IconOf } from '@/components/ui/icon';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { barStyle } from '@/lib/design/paint';
import { tone } from '@/lib/design/tones';
import { Tx } from '@/lib/i18n';
import { CurrencyMenu, LanguageMenu } from './top-bar-menus';

const DESIGNED = { color: tone('#2e1a8c'), from: tone('#2e1a8c'), to: tone('#5b14d6') };

/** Messages, language and currency above the header. */
export function TopBar({ topbar, hasGst }: { topbar: HeaderDesign['topbar']; hasGst: boolean }) {
  if (!topbar.show) return null;
  return (
    <div data-edit="header" className="relative isolate text-xs font-medium" style={barStyle(topbar.background, topbar.text, DESIGNED)}>
      <Backdrop background={topbar.background} />
      <div className="container-shell flex min-h-8 items-center justify-between gap-6 2xl:px-[calc(var(--gutter,1.5rem)+34px)]">
        <ul className="flex min-w-0 items-center md:h-8 md:flex-wrap md:overflow-hidden">
          {topbar.items.map(({ id, icon, text, url }, i) => (
            <li key={id} className={cn('flex min-h-8 items-center', i > 0 && 'max-md:hidden')}>
              {i > 0 && <span aria-hidden className="mx-5 h-3 w-px bg-current/30 xl:mx-[26px]" />}
              <Item url={url}>
                {icon && <IconOf icon={icon} size={17} strokeWidth={1.75} className="shrink-0" />}
                <Tx field={`topbar.items.${i}.text`}>{text}</Tx>
              </Item>
            </li>
          ))}
        </ul>
        <div className="flex shrink-0 items-center">
          {topbar.show_language && (
            <Feature name="language_menu">
              <LanguageMenu />
              {topbar.show_currency && <span aria-hidden className="mx-4 hidden h-3 w-px bg-current/30 sm:block" />}
            </Feature>
          )}
          {topbar.show_currency && <CurrencyMenu hasGst={hasGst} className="max-sm:hidden" />}
        </div>
      </div>
    </div>
  );
}

function Item({ url, children }: { url: string | null; children: ReactNode }) {
  // The one message of phones takes a second line rather than losing its end.
  const classes = 'flex items-center gap-2 max-md:leading-tight md:whitespace-nowrap';
  return url ? (
    <SmartLink href={url} className={cn(classes, 'hover:text-(--bar-hover,var(--color-sun-400))')}>
      {children}
    </SmartLink>
  ) : (
    <span className={classes}>{children}</span>
  );
}
