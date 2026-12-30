import type { DesignDoc } from '@/types/design';
import { PageHero } from '@/components/content/page-hero';
import { PICTURES } from '@/components/content/pictures';
import { Tx } from '@/lib/i18n';
import { routes } from '@/lib/urls';

/** Title band of the /offers page. */
export const OffersTop = ({ offers: { title, subtitle } }: { offers: Pick<DesignDoc['offers'], 'title' | 'subtitle'> }) => (
  <div data-edit="offers">
    <PageHero crumbs={[{ name: 'Offers', url: routes.offers }]} title={<Tx field="title">{title}</Tx>} text={subtitle && <Tx field="subtitle">{subtitle}</Tx>} picture={PICTURES.school} />
  </div>
);
