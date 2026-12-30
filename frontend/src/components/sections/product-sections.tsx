import { DealCard } from '@/components/store/deal-card';
import { ProductCard } from '@/components/store/product-card';
import { ProductSlider } from '@/components/store/product-rail';
import { RecentlyViewedRail } from '@/components/store/recently-viewed-rail';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { Tx } from '@/lib/i18n';
import { Title, type SectionProps } from './parts';

const GRID = { 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-5 xl:grid-cols-6' } as const;
const AUTOPLAY_MS = 4500;

/** Products from any source in a row to swipe or in a grid. */
export function Products({ settings, data, align, lead }: SectionProps<'products'>) {
  const products = data.products ?? [];
  if (!products.length) return null;
  return (
    <>
      <Title heading={settings} align={align ?? 'left'} lead={lead} viewAll={settings.view_all} className="mb-3" />
      {settings.layout === 'rail' ? (
        <ProductSlider label={settings.title || 'Products'} products={products} autoplay={settings.autoplay ? AUTOPLAY_MS : undefined} />
      ) : (
        <ul data-cols className={cn('grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 md:gap-3', GRID[settings.columns])}>
          {products.map((product) => (
            <li key={product.id} className="min-w-0">
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Tabbed products with the Deal of the Day beside them. Either half stands alone when the other is empty. */
export function Bestsellers({ settings, data, align, lead }: SectionProps<'bestsellers'>) {
  const { title } = settings;
  const deal = settings.show_deal ? (data.deal ?? null) : null;
  const tabs = settings.tabs.map((tab, at) => ({ ...tab, at, products: data.tabs?.[tab.id] ?? [] })).filter((tab) => tab.products.length > 0);
  const first = tabs[0];
  if (!first) return deal && <DealCard deal={deal} />;
  return (
    <div className={cn('grid gap-2.5', deal && 'xl:grid-cols-[minmax(0,1fr)_357px]')}>
      <Tabs key={tabs.map(({ id }) => id).join()} defaultValue={first.id} className="min-w-0 rounded-2xl border border-line bg-surface p-3 lg:px-1.5 lg:pt-2.5 lg:pb-1">
        <Title heading={settings} align={align ?? 'left'} lead={lead} viewAll={settings.view_all} className="mb-2.5 lg:pr-3.5 lg:pl-0.5 xl:max-[1400px]:gap-x-2.5">
          {tabs.length > 1 && <TabList label={title || 'Products'} tabs={tabs.map(({ id, label, at }) => ({ value: id, label: <Tx field={`settings.tabs.${at}.label`}>{label}</Tx> }))} className={cn(align !== 'center' && 'lg:pl-[8%] xl:max-[1400px]:gap-1.5 xl:max-[1400px]:pl-2.5 xl:max-[1400px]:[&>button]:px-3 xl:max-[1400px]:[&>button]:text-[12.5px] 2xl:pl-[10%]')} />}
        </Title>
        {tabs.map(({ id, label, products }) => (
          <TabPanel key={id} value={id}>
            <ProductSlider
              label={`${title}: ${label}`}
              products={products}
              slideClass={cn('basis-[47%] sm:basis-[31%] md:basis-1/4', deal ? 'lg:basis-1/5 xl:basis-1/4 min-[1400px]:basis-1/5 2xl:basis-1/6' : 'lg:basis-1/6 2xl:basis-1/8')}
            />
          </TabPanel>
        ))}
      </Tabs>
      {deal && <DealCard deal={deal} />}
    </div>
  );
}

/** Known only in the browser, so the section stays away until there is something to show. */
export function RecentlyViewed({ settings, align, lead }: SectionProps<'recently_viewed'>) {
  return <RecentlyViewedRail heading={<Title heading={settings} align={align ?? 'left'} lead={lead} className="mb-3" />} />;
}
