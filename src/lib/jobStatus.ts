// src/lib/jobStatus.ts
// ═══════════════════════════════════════════════════════════════════
//  Job status predicates.
//
//  Current statuses are Paid / Pending Payment / Unpaid / Completed /
//  Cancelled. The bare "Pending" from earlier builds is still present on
//  historical documents, so it is matched here rather than migrated —
//  reading it costs one comparison; rewriting years of jobs does not.
//
//  "Completed" counts as paid: the operator marks a job Completed at the
//  curb once they have been handed cash, and only reaches for Pending
//  Payment / Unpaid when money is actually outstanding.
// ═══════════════════════════════════════════════════════════════════

export const isStatusPaid = (s: string): boolean => s === 'Paid' || s === 'Completed';

export const isStatusUncollected = (s: string): boolean =>
  s === 'Pending Payment' || s === 'Unpaid' || s === 'Pending';

export const isStatusCancelled = (s: string): boolean => s === 'Cancelled';

/** Whether the job counts toward revenue and profit totals. */
export const isStatusActive = (s: string): boolean => !isStatusCancelled(s);
