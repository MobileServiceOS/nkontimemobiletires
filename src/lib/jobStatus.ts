// src/lib/jobStatus.ts
// ═══════════════════════════════════════════════════════════════════
//  Job status predicates.
//
//  Statuses: Scheduled / Paid / Pending Payment / Unpaid / Completed /
//  Cancelled. The bare "Pending" from earlier builds still exists on
//  historical documents, so it is matched here rather than migrated —
//  reading it costs one comparison; rewriting years of jobs does not.
//
//  "Completed" counts as paid: the operator marks a job Completed at the
//  curb once they have been handed cash, and only reaches for Pending
//  Payment / Unpaid when money is actually outstanding.
//
//  "Scheduled" is the one status that has NOT happened yet. It is
//  excluded from every revenue and profit total — a booking is not
//  money, and counting it would inflate the week before the work is
//  done. isStatusActive() is the single predicate the roll-ups filter
//  on, so that exclusion cannot be forgotten at one call site.
// ═══════════════════════════════════════════════════════════════════

export const isStatusPaid = (s: string): boolean => s === 'Paid' || s === 'Completed';

export const isStatusUncollected = (s: string): boolean =>
  s === 'Pending Payment' || s === 'Unpaid' || s === 'Pending';

export const isStatusCancelled = (s: string): boolean => s === 'Cancelled';

/** Booked for later — work not yet performed. */
export const isStatusScheduled = (s: string): boolean => s === 'Scheduled';

/** Whether the job counts toward revenue and profit totals. */
export const isStatusActive = (s: string): boolean =>
  !isStatusCancelled(s) && !isStatusScheduled(s);
