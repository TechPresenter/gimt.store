import { Feature } from '@/components/providers/features';
import { MediaImage } from '@/components/ui/media-image';
import { Button } from '@/components/ui/button';
import { routes } from '@/lib/urls';

/** Invitation to the quote form, for the side column of content pages. */
export const InstitutionCard = ({ kind }: { kind?: 'partnership' }) => (
  <Feature name="bulk_orders">
    <div className="overflow-hidden rounded-2xl bg-linear-to-b from-(--p-e8dcfb,#e8dcfb) to-[#cfe3fb]">
      <div className="p-5 pb-3">
        <h2 className="text-lg">{kind ? 'Become a partner institution' : 'Ordering for a school?'}</h2>
        <p className="mt-1">Tell us what you need and get a quotation for the full quantity.</p>
        <Button href={routes.bulkOrder(kind)} className="mt-3">
          Request a quote
        </Button>
      </div>
      <MediaImage src="/images/promo/institution.webp" alt="" width={737} height={406} sizes="300px" className="ml-auto h-32 w-auto" />
    </div>
  </Feature>
);
