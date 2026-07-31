// src/lib/customerInsights.ts
// ═══════════════════════════════════════════════════════════════════
//  Pure derivations about a customer. Ported from Mobile Service OS.
//
//  Tier boundaries and the 12-month inactivity rule are MSOS's, kept as
//  they are so the two apps describe the same customer the same way.
// ═══════════════════════════════════════════════════════════════════

export type VipTier = 'Standard' | 'Gold' | 'Platinum';
export type CustomerStatus = 'Active' | 'Inactive';

/**
 * Revenue tier:
 *   Standard  $0 – $999
 *   Gold      $1,000 – $2,499
 *   Platinum  $2,500+
 */
export function deriveVipTier(lifetimeRevenue: number): VipTier {
  if (!Number.isFinite(lifetimeRevenue) || lifetimeRevenue < 1000) return 'Standard';
  if (lifetimeRevenue >= 2500) return 'Platinum';
  return 'Gold';
}

/** Inactive means no job in the last 12 months. A customer with no job
 *  history at all is Active — they were just created, not neglected. */
export function deriveCustomerStatus(args: { lastJobAt?: string }): CustomerStatus {
  if (!args.lastJobAt) return 'Active';
  const last = Date.parse(args.lastJobAt);
  if (!Number.isFinite(last)) return 'Active';
  return last >= Date.now() - 365 * 24 * 60 * 60 * 1000 ? 'Active' : 'Inactive';
}

export interface VipProgress {
  nextTier: 'Gold' | 'Platinum' | null;
  remaining: number;
}

/** How much more spend reaches the next tier. Null once at Platinum. */
export function deriveVipProgress(lifetimeRevenue: number): VipProgress {
  const rev = Number.isFinite(lifetimeRevenue) ? Math.max(0, lifetimeRevenue) : 0;
  if (rev < 1000) return { nextTier: 'Gold', remaining: 1000 - rev };
  if (rev < 2500) return { nextTier: 'Platinum', remaining: 2500 - rev };
  return { nextTier: null, remaining: 0 };
}

/** Most frequent non-empty value. Ties keep the first one seen. */
export function mode<T extends string>(values: (T | undefined | null)[]): T | null {
  const counts = new Map<T, number>();
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  let best: T | null = null;
  let bestN = 0;
  for (const [v, n] of counts) {
    if (n > bestN) { best = v; bestN = n; }
  }
  return best;
}
