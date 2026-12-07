import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Bites Theory Delivery for Kitchens',
  description: 'Book Bites Theory riders for your kitchen\'s deliveries.',
  robots: { index: false, follow: false },
};

export default function MerchantLayout({ children }: { children: ReactNode }) {
  return children;
}
