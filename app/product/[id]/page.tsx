'use client';

import { use } from 'react';
import { useCatalog } from '../../lib/useCatalog';
import { useBrand } from '../../providers/BrandProvider';
import PearlDish from '../../components/pearl/PearlDish';
import BtDish from '../../components/bt/BtDish';

/* Each brand has its own dish page design (photo or clip, price, add to cart). */
export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const brand = useBrand();
  const { products, categories, loading } = useCatalog();
  const product = products.find((p) => p.id === Number(id));
  const Dish = brand.slug === 'pearl-platter' ? PearlDish : BtDish;
  return <Dish product={product} products={products} categories={categories} loading={loading} />;
}
