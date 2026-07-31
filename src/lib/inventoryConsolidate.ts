// src/lib/inventoryConsolidate.ts
// ═══════════════════════════════════════════════════════════════════
//  One-time cleanup for duplicate stock rows. Ported from MSOS.
//
//  computeInventoryIntel already SUMS on-hand across every row of a size,
//  so the counts are right whether or not this ever runs. This is the
//  matching cleanup for the stored data: collapse the rows so each size
//  is one line whose qty is the combined total.
//
//  Grouping is size + CONDITION. Formatting variants of a size fold
//  together, but a New/Used split stays as two rows — that distinction is
//  something the operator is deliberately tracking, and merging it would
//  destroy real information.
//
//  Non-destructive and idempotent: quantities and reservations are summed
//  into one survivor, never dropped, and re-running on already-clean data
//  reports mergedCount 0. Rows with no parseable size pass through
//  untouched, in place.
// ═══════════════════════════════════════════════════════════════════

import { sizeKey } from '@/lib/inventoryIntel';
import type { InventoryItem, ReservedSlot } from '@/types';

export interface ConsolidateResult {
  /** The collapsed list: survivors in first-seen order, odd rows in place. */
  next: InventoryItem[];
  /** Rows folded away (total rows − surviving rows). */
  mergedCount: number;
  /** Distinct sizes that had more than one row. */
  sizesAffected: number;
}

const num = (v: unknown): number => Number(v ?? 0) || 0;

const condOf = (i: InventoryItem): 'New' | 'Used' =>
  String(i.condition || '').trim().toLowerCase() === 'used' ? 'Used' : 'New';

/** '' for a blank or unparseable size — those are passed through. */
const groupKey = (i: InventoryItem): string => {
  const raw = (i.size || '').trim();
  const sk = raw ? sizeKey(raw) : '';
  return sk ? `${sk}|${condOf(i)}` : '';
};

interface Agg {
  firstId: string;
  size: string;
  qty: number;
  reservations: ReservedSlot[];
  reorderPoint: number;
  /** The row holding the most stock. Its descriptive fields represent the
   *  merged result, so the survivor reflects where the tires actually are
   *  rather than whichever row happened to be entered first. */
  dominant: InventoryItem;
}

export function consolidateInventoryBySize(items: readonly InventoryItem[]): ConsolidateResult {
  // Pass 1 — accumulate per group.
  const aggs = new Map<string, Agg>();
  const counts = new Map<string, number>();

  for (const i of items) {
    const key = groupKey(i);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);

    const q = num(i.qty);
    const prev = aggs.get(key);
    if (!prev) {
      aggs.set(key, {
        firstId: i.id,
        size: (i.size || '').trim(),
        qty: q,
        reservations: [...(i.reservations || [])],
        reorderPoint: num(i.reorderPoint ?? 1),
        dominant: i,
      });
    } else {
      prev.qty += q;
      prev.reservations.push(...(i.reservations || []));
      prev.reorderPoint = Math.max(prev.reorderPoint, num(i.reorderPoint ?? 1));
      // Strictly greater, so ties keep the first-seen row.
      if (q > num(prev.dominant.qty)) prev.dominant = i;
    }
  }

  const survivors = new Map<string, InventoryItem>();
  for (const [key, a] of aggs) {
    survivors.set(key, {
      ...a.dominant,
      id: a.firstId,
      size: a.size,
      qty: a.qty,
      reservations: a.reservations.length ? a.reservations : undefined,
      reorderPoint: a.reorderPoint,
    });
  }

  // Pass 2 — emit each survivor where its group first appeared.
  const emitted = new Set<string>();
  const next: InventoryItem[] = [];
  for (const i of items) {
    const key = groupKey(i);
    if (!key) { next.push(i); continue; }
    if (emitted.has(key)) continue;
    emitted.add(key);
    next.push(survivors.get(key)!);
  }

  // sizesAffected counts base SIZES, so a size with duplicates in both New
  // and Used is reported once — matching the "N sizes" copy shown to the user.
  let mergedCount = 0;
  const affectedSizes = new Set<string>();
  for (const [key, n] of counts) {
    if (n > 1) {
      mergedCount += n - 1;
      affectedSizes.add(key.split('|')[0]);
    }
  }

  return { next, mergedCount, sizesAffected: affectedSizes.size };
}
