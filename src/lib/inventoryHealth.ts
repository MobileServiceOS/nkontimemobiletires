// src/lib/inventoryHealth.ts
// ═══════════════════════════════════════════════════════════════════
//  Stock health buckets, ported from Mobile Service OS.
//
//    critical — qty 0, out of stock
//    low      — 0 < qty ≤ 1, one job from empty
//    dead     — qty > 1 but no job in that size within the window
//    healthy  — qty > 1 with recent demand
//
//  "Dead" is the bucket worth the code: a shelf full of a size nobody
//  asks for is cash that cannot be spent on the sizes that keep selling
//  out. Counting it needs job history, which is why this takes jobs
//  rather than reading the stock list alone.
//
//  Pure. No I/O, no React.
// ═══════════════════════════════════════════════════════════════════

import { normalizeTireSize } from '@/lib/tireSize';
import type { InventoryItem, Job } from '@/types';

export type InventoryHealthBucket = 'critical' | 'low' | 'healthy' | 'dead';

export const HEALTH_BUCKETS: InventoryHealthBucket[] = ['critical', 'low', 'healthy', 'dead'];

export const HEALTH_LABELS: Record<InventoryHealthBucket, string> = {
  critical: 'Out',
  low: 'Low',
  healthy: 'Healthy',
  dead: 'Dead',
};

export interface InventoryHealthOpts {
  /** Days without a matching job before a stocked size counts as dead. */
  deadDays?: number;
}

const DEFAULT_DEAD_DAYS = 90;

function daysBetween(a: string, b: string): number {
  const ta = new Date(`${a}T00:00:00Z`).getTime();
  const tb = new Date(`${b}T00:00:00Z`).getTime();
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return Infinity;
  return Math.max(0, Math.floor((ta - tb) / 86_400_000));
}

/** Sizes with a job inside the recency window. Built once per call so
 *  categorization is O(1) per item afterwards. */
function recentlySoldSizes(jobs: readonly Job[], today: string, deadDays: number): Set<string> {
  const set = new Set<string>();
  for (const j of jobs) {
    const size = normalizeTireSize(j.tireSize || '');
    if (!size || !j.date) continue;
    if (daysBetween(today, j.date) <= deadDays) set.add(size);
  }
  return set;
}

export function categorizeInventoryHealth(
  item: InventoryItem,
  jobs: readonly Job[],
  today: string,
  opts?: InventoryHealthOpts,
): InventoryHealthBucket {
  const qty = Number(item.qty || 0);
  if (qty === 0) return 'critical';
  if (qty <= 1) return 'low';
  const size = normalizeTireSize(item.size || '');
  // No parseable size means nothing to match jobs against — call it
  // healthy rather than accusing it of being dead on missing data.
  if (!size) return 'healthy';
  const sold = recentlySoldSizes(jobs, today, opts?.deadDays ?? DEFAULT_DEAD_DAYS);
  return sold.has(size) ? 'healthy' : 'dead';
}

export function inventoryHealthCounts(
  items: readonly InventoryItem[],
  jobs: readonly Job[],
  today: string,
  opts?: InventoryHealthOpts,
): Record<InventoryHealthBucket, number> {
  const sold = recentlySoldSizes(jobs, today, opts?.deadDays ?? DEFAULT_DEAD_DAYS);
  const counts: Record<InventoryHealthBucket, number> = { critical: 0, low: 0, healthy: 0, dead: 0 };
  for (const item of items) {
    const qty = Number(item.qty || 0);
    let bucket: InventoryHealthBucket;
    if (qty === 0) bucket = 'critical';
    else if (qty <= 1) bucket = 'low';
    else {
      const size = normalizeTireSize(item.size || '');
      bucket = !size || sold.has(size) ? 'healthy' : 'dead';
    }
    counts[bucket] += 1;
  }
  return counts;
}
