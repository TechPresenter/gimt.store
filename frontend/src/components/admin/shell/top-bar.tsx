'use client';

import { ChevronDown, CircleQuestionMark, Globe, LogOut, Menu, Plus, Search, SlidersHorizontal, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Dropdown } from '@/components/ui/dropdown';
import { Modal } from '@/components/ui/overlay';
import { visibleCreate } from '@/lib/admin/nav';
import { useAdmin } from '@/lib/admin/session';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { Avatar } from '../kit/avatar';
import { MyView } from '../look/my-view';
import { Notifications } from './notifications';
import { Trail } from './trail';

const ICON_BUTTON = 'relative flex size-10 shrink-0 items-center justify-center rounded-[11px] text-bar-ink transition-colors hover:bg-bar-hover';

interface TopBarProps {
  onSearch: () => void;
  onToggleMenu: () => void;
  menuLabel: string;
  /** Page that is shown, for the preview of the designer; the open page by default. */
  path?: string;
}

export function TopBar({ onSearch, onToggleMenu, menuLabel, path }: TopBarProps) {
  const pathname = usePathname();
  const { user, logout } = useAdmin();
  const toast = useToast();
  const [view, setView] = useState(false);
  const create = visibleCreate(user.permissions);

  return (
    <header className="sticky top-0 z-30 border-b border-bar-line backdrop-blur-md [background:var(--bar-ground)]">
      <div className="flex h-16 items-center gap-1 px-3 lg:gap-1.5 lg:px-6">
        <button type="button" aria-label={menuLabel} title={menuLabel} onClick={onToggleMenu} className={ICON_BUTTON}>
          <Menu size={22} aria-hidden />
        </button>
        <div className="ml-2 min-w-0 flex-1 max-lg:invisible">
          <Trail path={path ?? pathname} />
        </div>
        <button type="button" onClick={onSearch} className="mr-1 flex h-10 w-44 shrink-0 items-center gap-2.5 rounded-xl border border-bar-edge px-3.5 text-left text-sm text-bar-ink/70 transition-colors hover:border-bar-ink/30 hover:text-bar-ink max-md:hidden min-[90rem]:w-64">
          <Search size={17} aria-hidden className="shrink-0" />
          <span className="min-w-0 flex-1 truncate">Search</span>
          <kbd className="shrink-0 font-sans text-xs">Ctrl K</kbd>
        </button>
        <button type="button" aria-label="Search" onClick={onSearch} className={cn(ICON_BUTTON, 'md:hidden')}>
          <Search size={19} aria-hidden />
        </button>
        {create.length > 0 && (
          <Dropdown
            label="Create something new"
            align="end"
            menuClass="w-52"
            triggerClass="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-bar-edge px-3 text-sm font-semibold text-bar-ink transition-colors hover:bg-bar-hover max-sm:hidden"
            trigger={
              <>
                <Plus size={16} aria-hidden /> New
              </>
            }
            items={create.map(({ label, icon: Icon, href }) => ({ label, icon: <Icon size={17} />, href }))}
          />
        )}
        <a href="/" target="_blank" rel="noopener" aria-label="Open the shop" title="Open the shop" className={cn(ICON_BUTTON, 'max-sm:hidden')}>
          <Globe size={20} aria-hidden />
        </a>
        <Notifications triggerClass={ICON_BUTTON} />
        <Link href="/admin/help" aria-label="Help" title="Help" className={cn(ICON_BUTTON, 'max-sm:hidden')}>
          <CircleQuestionMark size={20} aria-hidden />
        </Link>
        <Dropdown
          label={`Your account: ${user.name}`}
          align="end"
          menuClass="w-60"
          triggerClass="ml-1 flex h-11 shrink-0 items-center gap-2 rounded-xl px-1 text-left text-bar-ink transition-colors hover:bg-bar-hover"
          trigger={
            <>
              <Avatar name={user.name} src={user.avatar} size={38} />
              <span className="max-w-36 min-w-0 leading-tight max-xl:hidden">
                <span className="block truncate text-sm font-semibold">{user.name}</span>
                <span className="block truncate text-[12.5px] opacity-75">{user.role_label}</span>
              </span>
              <ChevronDown size={16} aria-hidden className="opacity-70 max-xl:hidden" />
            </>
          }
          header={
            <>
              <span className="block truncate font-semibold text-ink-900">{user.name}</span>
              <span className="block truncate text-[13px] text-ink-500">{user.role_label}</span>
            </>
          }
          items={[
            { label: 'My profile', icon: <UserRound size={17} />, href: '/admin/profile' },
            { label: 'My view', icon: <SlidersHorizontal size={17} />, onSelect: () => setView(true) },
            { label: 'Open the shop', icon: <Globe size={17} />, onSelect: () => window.open('/', '_blank', 'noopener') },
            { label: 'Help', icon: <CircleQuestionMark size={17} />, href: '/admin/help' },
            null,
            { label: 'Log out', icon: <LogOut size={17} />, danger: true, onSelect: () => void logout().catch((error: unknown) => toast.error(errorMessage(error))) },
          ]}
        />
      </div>
      <Modal open={view} onClose={() => setView(false)} title="My view" size="sm">
        <MyView />
      </Modal>
    </header>
  );
}
