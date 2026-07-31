// src/lib/cashflow.ts
// ═══════════════════════════════════════════════════════════════════
//  Forward monthly run-rate. Ported from Mobile Service OS.
//
//  This is a PROJECTION, not a ledger fact. It takes the same trailing
//  averages the Insights page already shows and re-times them onto a
//  monthly axis, so it can never disagree with the numbers above it —
//  it only restates them.
//
//  Decomposition, each line visible in the UI so the math is legible:
//
//    projectedMonthlyRevenue  = avgWeeklyRevenue      × WEEKS_PER_MONTH
//    projectedMonthlyVariable = avgWeeklyVariableCost × WEEKS_PER_MONTH
//    recurringBurden          = monthly fixed overhead, passed in as-is
//    projectedMonthlyNet      = revenue − variable − recurringBurden
//
//  Variable cost is per-job COGS (tires, materials, travel) plus dated
//  one-off expenses. Recurring overhead is deliberately NOT in the
//  variable bucket — it enters exactly once, as its own line, so the
//  van insurance is not counted twice.
// ═══════════════════════════════════════════════════════════════════

/** Weeks per month. The same constant is used for every weekly↔monthly
 *  conversion in the app so the two directions round-trip. */
export const WEEKS_PER_MONTH = 4.33;

export interface CashFlowInput {
  avgWeeklyRevenue: number;
  /** Mean weekly per-job COGS (revenue − gross profit). */
  avgWeeklyJobCogs: number;
  /** Mean weekly dated one-off expense. */
  avgWeeklyNonRecurringExpense: number;
  /** Monthly sum of ACTIVE recurring expenses. */
  monthlyRecurringBurden: number;
  /** Weeks of data behind the averages — shown so the projection is
   *  not read as more certain than it is. */
  basisWeeks: number;
}

export interface CashFlowProjection {
  projectedMonthlyRevenue: number;
  projectedMonthlyVariableCost: number;
  recurringBurden: number;
  projectedMonthlyNet: number;
  basisWeeks: number;
}

/** Pure arithmetic — no dates, no I/O. */
export function projectCashFlow(input: CashFlowInput): CashFlowProjection {
  const projectedMonthlyRevenue = input.avgWeeklyRevenue * WEEKS_PER_MONTH;
  const projectedMonthlyVariableCost =
    (input.avgWeeklyJobCogs + input.avgWeeklyNonRecurringExpense) * WEEKS_PER_MONTH;
  return {
    projectedMonthlyRevenue,
    projectedMonthlyVariableCost,
    recurringBurden: input.monthlyRecurringBurden,
    projectedMonthlyNet:
      projectedMonthlyRevenue - projectedMonthlyVariableCost - input.monthlyRecurringBurden,
    basisWeeks: input.basisWeeks,
  };
}
