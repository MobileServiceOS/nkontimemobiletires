// src/lib/inventoryPlan.ts
// ═══════════════════════════════════════════════════════════════════
//  Drawing tires off the van for a job, and putting them back.
//
//  Planning is deliberately separated from applying: planInventoryDeduction
//  returns what WOULD be taken (including a shortfall when stock cannot
//  cover the job) without mutating anything, so the caller can record the
//  plan on the job document. That record is what makes the draw-down
//  reversible — deleting a job replays its own deductions rather than
//  guessing which rows to credit back.
//
//  Allocation order: new tires before used, then largest pile first. That
//  keeps used stock available for the customers who ask for it, and avoids
//  splintering a job across four rows when one row could cover it.
// ═══════════════════════════════════════════════════════════════════

import { normalizeTireSize } from '@/lib/tireSize';
import type { DeductionPlan, InventoryDeduction, InventoryItem } from '@/types';

type SetInventory = (updater: (prev: InventoryItem[]) => InventoryItem[]) => void;

/**
 * Work out how to cover `qtyNeeded` of `tireSize` from stock.
 *
 * `preferredId` (the row the operator picked on the job form) is tried
 * first, then the rest in allocation order. Returns null when the size is
 * unusable or nothing matches; a non-null result may still carry a
 * `shortfall` the caller should surface.
 */
export function planInventoryDeduction(
  inventory: InventoryItem[] | null | undefined,
  tireSize: string,
  qtyNeeded: number,
  preferredId?: string,
): DeductionPlan | null {
  const targetSize = normalizeTireSize(tireSize);
  if (!targetSize || !qtyNeeded || qtyNeeded <= 0) return null;

  const candidates = (inventory || []).filter(
    (i) => normalizeTireSize(i.size) === targetSize && (Number(i.qty) || 0) > 0,
  );
  if (candidates.length === 0) return null;

  const sorted = candidates.slice().sort((a, b) => {
    const ac = String(a.condition || 'new').toLowerCase() === 'new' ? 0 : 1;
    const bc = String(b.condition || 'new').toLowerCase() === 'new' ? 0 : 1;
    if (ac !== bc) return ac - bc;
    return (Number(b.qty) || 0) - (Number(a.qty) || 0);
  });

  const ordered = preferredId
    ? [
        ...sorted.filter((r) => String(r.id) === String(preferredId)),
        ...sorted.filter((r) => String(r.id) !== String(preferredId)),
      ]
    : sorted;

  const plan: InventoryDeduction[] = [];
  let remaining = qtyNeeded;
  for (const row of ordered) {
    if (remaining <= 0) break;
    const have = Number(row.qty) || 0;
    const take = Math.min(have, remaining);
    plan.push({
      id: String(row.id),
      size: String(row.size || ''),
      condition: String(row.condition || 'New'),
      before: have,
      deducted: take,
      after: have - take,
    });
    remaining -= take;
  }

  return { plan, totalDeducted: qtyNeeded - remaining, shortfall: remaining };
}

/** Commit a plan to stock. Rows are set to their planned `after` value. */
export function applyInventoryDeduction(
  plan: DeductionPlan | null,
  setInventory: SetInventory,
): void {
  if (!plan || !Array.isArray(plan.plan) || plan.plan.length === 0) return;
  const byId: Record<string, number> = {};
  plan.plan.forEach((step) => { byId[step.id] = step.after; });
  setInventory((prev) => {
    const arr = Array.isArray(prev) ? prev : [];
    return arr.map((i) => (byId[i.id] !== undefined ? { ...i, qty: byId[i.id] } : i));
  });
}

/**
 * Credit a job's deductions back to stock — used when a job is deleted.
 *
 * This ADDS the recorded amounts rather than restoring the `before`
 * snapshot: stock has almost certainly moved since the job was logged, and
 * writing back a stale absolute count would silently erase later changes.
 */
export function restoreInventoryDeduction(
  deductions: InventoryDeduction[] | null | undefined,
  setInventory: SetInventory,
): void {
  if (!Array.isArray(deductions) || deductions.length === 0) return;
  const addMap: Record<string, number> = {};
  deductions.forEach((d) => {
    addMap[d.id] = (addMap[d.id] || 0) + (Number(d.deducted) || 0);
  });
  setInventory((prev) => {
    const arr = Array.isArray(prev) ? prev : [];
    return arr.map((i) => (addMap[i.id] ? { ...i, qty: (Number(i.qty) || 0) + addMap[i.id] } : i));
  });
}
