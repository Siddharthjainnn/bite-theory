'use client';

/**
 * Which brand an order is for, on staff screens (kitchen, live orders, rider).
 * Uses each brand's own colours as real values (staff screens are themed as
 * Bites Theory), so a Pearl Platter bag is never packed as Bites Theory.
 */
import { brandById, BRANDS } from '../lib/brands';

export const brandOfId = brandById;

/** Rider payloads carry the brand by name. */
export function brandIdOfName(name: string | null | undefined): number {
  const n = String(name || '').trim().toLowerCase();
  return Object.values(BRANDS).find((b) => b.name.toLowerCase() === n)?.id ?? 1;
}

export default function BrandBadge({ brandId, name, size = 'sm', onlyOther = false }: {
  brandId?: number | null; name?: string | null; size?: 'sm' | 'md';
  /** hide for the main brand (Bites Theory) — rider screens flag only the other bags */
  onlyOther?: boolean;
}) {
  const b = brandOfId(brandId ?? brandIdOfName(name));
  if (onlyOther && b.id === 1) return null;
  return (
    <span
      title={b.name}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap',
        fontSize: size === 'md' ? 12 : 10.5, fontWeight: 900, letterSpacing: '.02em',
        padding: size === 'md' ? '4px 10px' : '3px 8px', borderRadius: 99,
        background: b.colors.dark, color: '#fff', border: `1.5px solid ${b.colors.orange}`,
      }}
    >
      {b.name}
    </span>
  );
}
