'use client';

import { Share2 } from 'lucide-react';
import { useFeature } from '@/components/providers/features';
import { useToast } from '@/components/providers/toast';
import { IconButton } from '@/components/ui/button';

/** The phone's share sheet where there is one, otherwise the link is copied. */
export function ShareButton({ name }: { name: string }) {
  const toast = useToast();
  const { isOn, only } = useFeature('share_button');
  if (!isOn) return null;
  async function share() {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: name, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success('Link copied');
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error(`Your browser blocked sharing. The link is ${url}`);
    }
  }
  return <IconButton label="Share this product" icon={<Share2 size={18} />} round onClick={share} className={only ?? undefined} />;
}
