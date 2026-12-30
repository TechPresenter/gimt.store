import { AccountShell } from '@/components/account/account-shell';

export default function AccountLayout({ children }: LayoutProps<'/account'>) {
  return <AccountShell>{children}</AccountShell>;
}
