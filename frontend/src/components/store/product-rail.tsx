import type { ReactNode } from 'react';
import type { ProductCard as Product } from '@/types/api';
import { Carousel } from '@/components/ui/carousel';
import { SectionHeading } from '@/components/ui/section-heading';
import { cn } from '@/lib/cn';
import { ProductCard } from './product-card';

/** Slides per view: about 2 on phones, exactly 6 or 7 over the full width of a laptop, 7 and a half on wide screens. */
const SLIDE = 'basis-[46%] sm:basis-[31%] md:basis-[24%] lg:basis-[19.2%] xl:basis-[200px] xl:max-[1400px]:@min-[1100px]:basis-1/6 min-[1400px]:max-2xl:@min-[1100px]:basis-1/7';

interface ProductSliderProps {
  label: string;
  products: Product[];
  slideClass?: string;
  /** Milliseconds until it moves on by itself. */
  autoplay?: number;
  className?: string;
}

/** Just the swipeable row of cards. */
export function ProductSlider({ label, products, slideClass = SLIDE, autoplay, className }: ProductSliderProps) {
  return (
    <Carousel label={label} slideClass={slideClass} autoplay={autoplay} loop={!!autoplay} gap={10} arrowClass="lg:first-of-type:-left-3 lg:last-of-type:-right-3" className={cn('@container', className)}>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </Carousel>
  );
}

interface ProductRailProps extends ProductSliderProps {
  title: ReactNode;
  icon?: string | ReactNode;
  subtitle?: ReactNode;
  viewAll?: string;
  /** Chips beside the title. */
  children?: ReactNode;
}

/** Heading and slider. Renders nothing without products. */
export function ProductRail({ title, icon, subtitle, viewAll, children, className, ...slider }: ProductRailProps) {
  if (!slider.products.length) return null;
  return (
    <section className={cn('min-w-0', className)}>
      <SectionHeading title={title} icon={icon} subtitle={subtitle} viewAll={viewAll} className="mb-3">
        {children}
      </SectionHeading>
      <ProductSlider {...slider} />
    </section>
  );
}
