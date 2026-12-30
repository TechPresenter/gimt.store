/** Pages of the panel that show more about an incident. */
const PAGES: Record<string, { label: string; href: string }> = {
  account_locked: { label: 'Accounts', href: '/admin/security/users' },
  two_factor_reset: { label: 'Accounts', href: '/admin/security/users' },
  address_blocked: { label: 'IP rules', href: '/admin/security/addresses' },
  guessing: { label: 'Sign-in history', href: '/admin/security/history?result=failed' },
  check_failed: { label: 'Checks', href: '/admin/security' },
  backup_failed: { label: 'Backups', href: '/admin/security/backups' },
  restore: { label: 'Backups', href: '/admin/security/backups' },
  lockdown: { label: 'Site control', href: '/admin/security/emergency' },
  sign_out: { label: 'Site control', href: '/admin/security/emergency' },
};

export const pageOf = (kind: string) => PAGES[kind];
