// src/lib/inventoryRestock.ts
// ═══════════════════════════════════════════════════════════════════
//  Recording a restock from the reorder list. Ported from MSOS.
//
//  The app records stock, it does not place purchase orders — so
//  "reorder" here means "these arrived, add them."
//
//  Quantity goes onto the first existing row for the size. When the size
//  has no row at all it creates one, because the reorder list surfaces
//  sizes that SOLD but were never stocked (bought per-job), and those are
//  exactly the ones worth starting to carry.
// ═══════════════════════════════════════════════════════════════════

import { uid } from '@/lib/format';
import { sizeKey } from '@/lib/inventoryIntel';
import { sanitizeInvItem } from '@/lib/sanitize';
import type { InventoryItem } from '@/types';

export function addStockForSize(
  list: readonly InventoryItem[],
  size: string,
  addQty: number,
): InventoryItem[] {
  const key = sizeKey(size || '');
  const add = Math.max(0, Math.floor(Number(addQty) || 0));
  if (!key || add <= 0) return list.slice();

  const idx = list.findIndex((i) => sizeKey(i.size || '') === key);
  if (idx >= 0) {
    const next = list.slice();
    next[idx] = { ...next[idx], qty: (Number(next[idx].qty) || 0) + add };
    return next;
  }

  return [
    sanitizeInvItem({ id: uid(), size: (size || '').trim(), qty: add, condition: 'New', reorderPoint: 1 }),
    ...list,
  ];
}
