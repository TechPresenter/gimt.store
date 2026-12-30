import type { AdminMe } from '@/types/admin';
import type { SecurityPerson, SecurityPolicy } from '@/types/security';

type Rules = Pick<SecurityPolicy, 'two_factor_roles' | 'password_days'>;

/** null = the server does not know the age of this password; then the age of the account counts there. */
const isOlder = (iso: string | null, days: number) => (days === 0 ? false : iso === null ? null : Date.now() - Date.parse(iso) > days * 86_400_000);
const names = (people: SecurityPerson[]) => (people.length > 3 ? `${people.length} people have` : people.length > 1 ? `${people.slice(0, -1).map(({ name }) => name).join(', ')} and ${people.at(-1)?.name} have` : `${people[0]?.name} has`);

/** What new rules ask of people right after saving, the person who saves them first. Empty = nothing to warn about. */
export function effectsOf(before: Rules, after: Rules, { roles, people, me }: { roles: SecurityPolicy['roles']; people: SecurityPerson[]; me: AdminMe | null }): string[] {
  const effects: string[] = [];
  const active = people.filter((person) => person.status === 'active' && !person.is_self);

  const added = after.two_factor_roles.filter((role) => !before.two_factor_roles.includes(role));
  const labels = roles.filter(({ key }) => added.includes(key)).map(({ label }) => label);
  if (me && added.includes(me.user.role) && !me.security?.two_factor) effects.push('You have to set up two-factor sign-in right after saving. Until then you can open only your profile, so have your phone at hand.');
  const without = active.filter((person) => labels.includes(person.role_label) && !person.two_factor);
  if (without.length) effects.push(`${names(without)} to set up two-factor sign-in before going on.`);

  if (after.password_days === 0 || (before.password_days > 0 && after.password_days >= before.password_days)) return effects;
  const expires = (person: SecurityPerson) => isOlder(person.password_changed_at, before.password_days) !== true && isOlder(person.password_changed_at, after.password_days);
  const self = people.find((person) => person.is_self);
  const own = self ? expires(self) : null;
  if (own !== false) effects.push(`Your password ${own ? 'is' : 'may be'} older than ${after.password_days} days. ${own ? 'You' : 'Then you'} have to choose a new one right after saving.`);
  const old = active.filter((person) => expires(person) === true);
  if (old.length) effects.push(`${names(old)} to choose a new password before going on.`);
  if (active.some((person) => expires(person) === null)) effects.push('Everybody with a password of unknown age may have to choose a new one.');
  return effects;
}
