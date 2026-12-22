import { formatQty } from '@/lib/format';
import type { StockTag } from '@/api/inventory';

/**
 * Stock as packs + loose, e.g. 1020 bolus with a box of 100 → "10 box + 20 bolus".
 * Display only; the stored stock is always in base units.
 */
export function formatPacks(
  baseQty: string,
  baseUnit: string,
  pack: { unitName: string; baseQty: string } | null,
): string {
  const total = Number(baseQty);
  if (!pack || total === 0) return `${formatQty(baseQty)} ${baseUnit}`;
  const size = Number(pack.baseQty);
  const packs = Math.floor(total / size);
  const loose = Math.round((total - packs * size) * 1000) / 1000;
  if (packs === 0) return `${formatQty(loose)} ${baseUnit}`;
  return loose > 0
    ? `${formatQty(packs)} ${pack.unitName} + ${formatQty(loose)} ${baseUnit}`
    : `${formatQty(packs)} ${pack.unitName}`;
}

export const TAG_STYLE: Record<StockTag, { label: string; cls: string }> = {
  ok: { label: 'OK', cls: 'bg-ok-bg text-ok' },
  low: { label: 'Low stock', cls: 'bg-warn-bg text-warn' },
  near_expiry: { label: 'Near expiry', cls: 'bg-warn-bg text-warn' },
  expired: { label: 'Expired', cls: 'bg-danger-bg text-danger' },
  out: { label: 'Out of stock', cls: 'bg-danger-bg text-danger' },
};