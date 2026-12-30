'use client';

import { ChevronDown } from 'lucide-react';
import { Dropdown } from '@/components/ui/dropdown';
import { cn } from '@/lib/cn';
import { setLang, useLang, useT } from '@/lib/i18n';

const TRIGGER = 'flex h-8 items-center gap-1 rounded px-1 whitespace-nowrap hover:text-(--bar-hover,var(--color-sun-400))';

export function LanguageMenu() {
  const t = useT();
  const lang = useLang();
  const name = lang === 'hi' ? 'हिन्दी' : 'English';
  return (
    <Dropdown
      align="end"
      triggerClass={TRIGGER}
      label={`${t('top.language')}: ${name}`}
      trigger={
        <>
          {name}
          <ChevronDown size={14} aria-hidden />
        </>
      }
      items={[
        { label: 'English', checked: lang === 'en', onSelect: () => setLang('en') },
        { label: <span lang="hi">हिन्दी</span>, checked: lang === 'hi', onSelect: () => setLang('hi') },
      ]}
    />
  );
}

/** @param hasGst the seller is registered for GST, so prices include it */
export function CurrencyMenu({ hasGst, className }: { hasGst: boolean; className?: string }) {
  const t = useT();
  return (
    <Dropdown
      align="end"
      triggerClass={cn(TRIGGER, className)}
      label={`${t('top.currency')}: ₹ INR`}
      trigger={
        <>
          ₹ INR
          <ChevronDown size={14} aria-hidden />
        </>
      }
      header={<p className="max-w-52 text-[13px]">{t(hasGst ? 'top.currencyNoteGst' : 'top.currencyNote')}</p>}
      items={[{ label: '₹ INR', checked: true }]}
    />
  );
}
