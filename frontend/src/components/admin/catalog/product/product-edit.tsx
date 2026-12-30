'use client';

import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { AdminProduct } from '@/types/admin';
import { ProductEditor } from './product-editor';

export function ProductEdit({ id }: { id: string }) {
  const product = useAdminData<AdminProduct>(`/products/${id}`);
  return (
    <Loaded of={product} backHref="/admin/products">
      {(data) => (
        <>
          <PageHeader title={data.name} crumbs={[{ label: 'Products', href: '/admin/products' }]} description={`SKU ${data.sku}`} badge={<StatusPill set="product" value={data.status} />} />
          <ProductEditor key={data.id} product={data} onChange={product.setData} />
        </>
      )}
    </Loaded>
  );
}
