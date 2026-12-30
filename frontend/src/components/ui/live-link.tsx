'use client';

import type { ComponentProps } from 'react';
import { useFeatures } from '@/components/providers/features';
import { pathIsOn } from '@/lib/design/features';
import { SmartLink } from './smart-link';

type Props = Omit<ComponentProps<typeof SmartLink>, 'href'> & { href: string };

/** A link to pages that can be switched off, such as those of authors and brands: then only its words stay. */
export function LiveLink({ href, ...props }: Props) {
  const isLive = pathIsOn(useFeatures(), href);
  return isLive ? <SmartLink href={href} {...props} /> : <span className="font-semibold text-ink-900">{props.children}</span>;
}
/** A link that says nothing without its page, such as "View all": then it goes. */
export function LinkIfLive({ href, ...props }: Props) {
  return pathIsOn(useFeatures(), href) && <SmartLink href={href} {...props} />;
}
