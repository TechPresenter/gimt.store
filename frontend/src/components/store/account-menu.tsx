'use client';

import { ChevronDown, CircleUserRound, Library, LogOut, MapPin, Package, User, UserRoundPen } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/components/providers/auth';
import { useFeature } from '@/components/providers/features';
import { useToast } from '@/components/providers/toast';
import { Dropdown, type MenuItem } from '@/components/ui/dropdown';
import { SmartLink } from '@/components/ui/smart-link';
import { errorMessage } from '@/lib/api-client';
import { useT } from '@/lib/i18n';
import { loginUrl, routes } from '@/lib/urls';

const PILL =
  'flex h-[34px] items-center gap-2 rounded-full bg-linear-to-r from-login-from to-login-to px-4 text-[12.5px] font-semibold whitespace-nowrap text-btn-ink btn-ring transition hover:brightness-115 2xl:pr-[18px] 2xl:pl-4';

/** "Sign In / Register" for guests, a menu for members. */
export function AccountMenu() {
  const t = useT();
  const toast = useToast();
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const canRegister = useFeature('registration').isOn;

  if (!user) {
    return (
      <SmartLink href={loginUrl(pathname)} className={PILL}>
        <User size={18} aria-hidden />
        {t(canRegister ? 'header.signIn' : 'header.signInOnly')}
      </SmartLink>
    );
  }

  const items: (MenuItem | null)[] = [
    { label: t('account.overview'), href: routes.account, icon: <CircleUserRound size={18} /> },
    { label: t('account.orders'), href: routes.orders, icon: <Package size={18} /> },
    { label: t('account.library'), href: routes.library, icon: <Library size={18} /> },
    { label: t('account.addresses'), href: routes.addresses, icon: <MapPin size={18} /> },
    { label: t('account.profile'), href: routes.profile, icon: <UserRoundPen size={18} /> },
    null,
    { label: t('account.signOut'), onSelect: () => void logout().catch((error: unknown) => toast.error(errorMessage(error))), icon: <LogOut size={18} />, danger: true },
  ];
  return (
    <Dropdown
      align="end"
      menuClass="min-w-60"
      triggerClass={PILL}
      header={
        <div data-clarity-mask="true">
          <p className="truncate font-semibold text-ink-900">{user.name}</p>
          <p className="truncate text-[13px] text-ink-500">{user.email}</p>
        </div>
      }
      items={items}
      trigger={
        <>
          <User size={18} aria-hidden />
          <span data-clarity-mask="true" className="max-w-28 truncate">{t('account.hello', { name: user.name.split(' ')[0] ?? user.name })}</span>
          <ChevronDown size={15} aria-hidden />
        </>
      }
    />
  );
}
