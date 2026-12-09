'use client';

export const dynamic = 'force-dynamic';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import AppShell from '../components/AppShell';
import CartBar from '../components/CartBar';
import { useCatalog } from '../lib/useCatalog';
import { useBrand } from '../providers/BrandProvider';
import PearlMenu from '../components/pearl/PearlMenu';
import BtMenu from '../components/bt/BtMenu';

/* Each brand has its own menu design; both read ?q= (search) and ?cat= (jump to a category). */
function MenuInner() {
  const brand = useBrand();
  const { products, categories, loading, error } = useCatalog();
  const params = useSearchParams();
  const props = {
    products,
    categories,
    loading,
    error,
    initialQ: params.get('q') || '',
    initialCat: Number(params.get('cat')) || null,
  };
  return (
    <AppShell footerExtra={<CartBar />}>
      {brand.slug === 'pearl-platter' ? <PearlMenu {...props} /> : <BtMenu {...props} />}
    </AppShell>
  );
}

export default function MenuPage() {
  return (
    <Suspense fallback={null}>
      <MenuInner />
    </Suspense>
  );
}
