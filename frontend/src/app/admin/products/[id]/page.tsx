import type { Metadata } from 'next';
import { ProductEdit } from '@/components/admin/catalog/product/product-edit';

export const metadata: Metadata = { title: 'Edit product' };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  return <ProductEdit id={(await params).id} />;
}
