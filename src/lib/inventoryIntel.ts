// src/lib/inventoryIntel.ts
// ═══════════════════════════════════════════════════════════════════
//  Deterministic inventory intelligence — pure, on-device, no AI.
//
//  Ported from Mobile Service OS. Turns the stock list plus a per-size
//  demand map into the three lists a tire operation actually runs on:
//    • reorderNow — in demand AND at or below its reorder point
//    • fastMovers — highest demand
//    • deadStock  — in stock but no demand, ranked by cash tied up
//
//  Two rules from the MSOS implementation are load-bearing:
//
//  1. DEMAND IS COUNTED IN JOBS, NOT TIRES. One job selling a set of four
//     is ONE demand event, the same as a single-tire job. Ranking by tire
//     count would put every set-buy above every repair and bury the sizes
//     that actually come up most often.
//  2. ON-HAND IS SUMMED PER SIZE. Stock can hold several rows for one size
//     (a New/Used split, or duplicates from separate imports). Reorder and
//     dead-stock read the SUMMED total, keyed by sizeKey so "225/65R17",
//     "225/65/17" and "225 65 17" group as one. Aggregated at read time —
//     no rows are merged or deleted here.
//
//  ADAPTED FOR N&K: MSOS counts demand only from jobs with status
//  'Completed'. N&K's status set is Paid / Pending Payment / Unpaid /
//  Completed / Cancelled, where a 'Paid' job is the most common finished
//  state — filtering on 'Completed' alone would miss most real demand. It
//  counts every non-cancelled job instead.
// ═══════════════════════════════════════════════════════════════════

import { isStatusCancelled } from '@/lib/jobStatus';
import type { InventoryItem, Job } from '@/types';

/**
 * Canonical grouping key for a tire size. Uppercases, strips every
 * non-alphanumeric character, then drops the section letters between
 * aspect and rim, so
 *   "225/65R17", "225/65/17", "225-65-17", "225 65 17", "225/65ZR17"
 * all collapse to "2256517".
 *
 * Deliberately more aggressive than normalizeTireSize(), which keeps the
 * "R" and so treats the slash and R spellings as different sizes — that
 * gap is what let duplicate rows hide from the reorder list.
 */
export function sizeKey(s: string): string {
  const compact = (s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  return compact.replace(/^(\d{3})(\d{2})[A-Z]+(\d{2})$/, '$1$2$3') || compact;
}

/** Per-size demand within a window. `jobs` is the ranking signal. */
export interface SizeDemand {
  jobs: number;
  units: number;
  revenue: number;
}

export interface IntelItem {
  /** Representative row id — React key only. */
  id: string;
  /** Display size: the first raw string seen for this size. */
  size: string;
  /** Consolidated on-hand, summed across every row of this size. */
  qty: number;
  /** Highest reorder point set across the size's rows (default 1). */
  reorderPoint: number;
  /** Distinct jobs this size appeared in within the window. */
  jobs: number;
  /** Tires moved in the window — shown, but not used for ranking. */
  units: number;
  revenue: number;
  /** Consolidated qty × unit cost: cash sitting on the shelf. */
  tiedValue: number;
}

export interface InventoryIntel {
  reorderNow: IntelItem[];
  fastMovers: IntelItem[];
  deadStock: IntelItem[];
  reorderCount: number;
  deadStockValue: number;
  deadStockCount: number;
}

/** Demand lookback. 'all' ignores the date entirely. */
export type DemandWindow = 7 | 30 | 90 | 'all';

export const DEMAND_WINDOWS: readonly (readonly [DemandWindow, string])[] = [
  [7, 'Week'], [30, '30d'], [90, '90d'], ['all', 'All'],
];

/** Short suffix for a demand label, e.g. "8 jobs/90d". */
export const windowSuffix = (w: DemandWindow): string => (w === 'all' ? '' : `/${w}d`);

const TOP = 5;
const DEFAULT_WINDOW_DAYS = 30;

/**
 * Per-size demand within a rolling window, keyed by sizeKey. One
 * non-cancelled job is one demand event for its size regardless of how
 * many tires it moved; units and revenue accumulate alongside for display.
 */
export function computeSizeDemand(
  jobs: readonly Job[] | null | undefined,
  opts: { windowDays?: DemandWindow; now?: Date } = {},
): Map<string, SizeDemand> {
  const m = new Map<string, SizeDemand>();
  if (!jobs) return m;
  const { windowDays = DEFAULT_WINDOW_DAYS, now = new Date() } = opts;
  const cutoff = windowDays === 'all' ? -Infinity : now.getTime() - windowDays * 86_400_000;

  for (const j of jobs) {
    // Cancelled only — a SCHEDULED job is excluded from revenue but is
    // very much demand: those tires need to be on the van on the day.
    if (isStatusCancelled(j.status)) continue;
    const size = sizeKey(j.tireSize || '');
    if (!size) continue;
    if (windowDays !== 'all') {
      const t = new Date(`${j.date || ''}T00:00:00Z`).getTime();
      if (!Number.isFinite(t) || t < cutoff) continue;
    }
    const d = m.get(size) ?? { jobs: 0, units: 0, revenue: 0 };
    d.jobs += 1;
    d.units += Number(j.qty || 0) || 1;
    d.revenue += Number(j.revenue || 0) || 0;
    m.set(size, d);
  }
  return m;
}

/** Priority order: demand events desc → out-of-stock first → revenue → units. */
function byDemand(a: IntelItem, b: IntelItem): number {
  if (b.jobs !== a.jobs) return b.jobs - a.jobs;
  const aOut = a.qty === 0;
  const bOut = b.qty === 0;
  if (aOut !== bOut) return aOut ? -1 : 1;
  if (b.revenue !== a.revenue) return b.revenue - a.revenue;
  return b.units - a.units;
}

/** Build the intelligence lists. Pure — same inputs, same output. */
export function computeInventoryIntel(
  items: readonly Partial<InventoryItem>[],
  demandBySize: Map<string, SizeDemand>,
): InventoryIntel {
  const bySize = new Map<string, IntelItem>();

  for (const i of items) {
    const raw = String(i.size ?? '').trim();
    if (!raw) continue;
    const key = sizeKey(raw);
    if (!key) continue;

    const qty = Number(i.qty) || 0;
    const cost = Number(i.cost) || 0;
    const rp = Number(i.reorderPoint ?? 1);
    const prev = bySize.get(key);

    if (prev) {
      prev.qty += qty;
      prev.tiedValue += qty * cost;
      prev.reorderPoint = Math.max(prev.reorderPoint, rp);
    } else {
      const d = demandBySize.get(key);
      bySize.set(key, {
        id: String(i.id ?? key),
        size: raw,
        qty,
        reorderPoint: rp,
        jobs: d?.jobs ?? 0,
        units: d?.units ?? 0,
        revenue: d?.revenue ?? 0,
        tiedValue: qty * cost,
      });
    }
  }

  const enriched = Array.from(bySize.values());
  const reorder = enriched.filter((i) => i.jobs > 0 && i.qty <= i.reorderPoint).sort(byDemand);
  const fast = enriched.filter((i) => i.jobs > 0).sort(byDemand);
  const dead = enriched
    .filter((i) => i.qty > 0 && i.jobs === 0)
    .sort((a, b) => b.tiedValue - a.tiedValue);

  return {
    reorderNow: reorder.slice(0, TOP),
    fastMovers: fast.slice(0, TOP),
    deadStock: dead.slice(0, TOP),
    reorderCount: reorder.length,
    deadStockValue: dead.reduce((s, i) => s + i.tiedValue, 0),
    deadStockCount: dead.length,
  };
}
