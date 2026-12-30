import Link from 'next/link';
import type { ComponentProps } from 'react';

type Props = Omit<ComponentProps<typeof Link>, 'href'> & { href: string };

/** next/link for store pages; a plain <a> for other sites, files served by PHP, tel: and mailto:. */
export function SmartLink({ href, prefetch, replace, scroll, ...props }: Props) {
  const external = /^https?:\/\//.test(href);
  if (external || /^([a-z]+:|#|\/(api|media|feeds)\/)/.test(href)) {
    return <a href={href} {...(external && { target: '_blank', rel: 'noopener noreferrer' })} {...props} />;
  }
  return <Link href={href} prefetch={prefetch} replace={replace} scroll={scroll} {...props} />;
}
