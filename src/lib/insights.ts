// src/lib/insights.ts
// ═══════════════════════════════════════════════════════════════════
//  Everything the Insights page shows, computed in one pass.
//
//  Ported from Mobile Service OS and reduced to N&K's data. MSOS's
//  expense analysis is category-driven — its expenses carry a category
//  and a recurring flag. N&K has two separate concepts already: dated
//  one-off Expenses, and recurring overhead living on the settings doc.
//  So the categories are dropped and the burden is read from settings,
//  which keeps a single source of truth rather than inventing a
//  parallel one.
//
//  Every figure here filters on isStatusActive, so cancelled work and
//  future bookings stay out of the money. Trends are zero-filled to a
//  fixed window length — a quiet week must show as a zero, not vanish
//  and make the line look continuous.
// ═══════════════════════════════════════════════════════════════════

import { projectCashFlow, WEEKS_PER_MONTH, type CashFlowProjection } from '@/lib/cashflow';
import { customerIdForJob } from '@/lib/customers';
import { r2 } from '@/lib/format';
import { isStatusActive, isStatusPaid, isStatusUncollected } from '@/lib/jobStatus';
import { jobGrossProfit, monthlyFixed } from '@/lib/pricing';
import { getMonthKey, getWeekStart } from '@/lib/week';
import type { Expense, Job, Settings } from '@/types';

export interface WeekPoint {
  weekStart: string;
  revenue: number;
  profit: number;
  jobs: number;
}

export interface MonthPoint {
  /** 'YYYY-MM' */
  month: string;
  revenue: number;
  profit: number;
  count: number;
}

export interface ServiceStat {
  service: string;
  revenue: number;
  profit: number;
  count: number;
  /** Mean profit per job — what decides which work to chase. */
  avgProfit: number;
}

export interface SourceStat {
  source: string;
  revenue: number;
  count: number;
}

export interface CityStat {
  city: string;
  revenue: number;
  profit: number;
  count: number;
}

export type AgingBucket = '0-7d' | '8-30d' | '31-60d' | '60d+';

export interface AgingRow {
  bucket: AgingBucket;
  count: number;
  total: number;
}

export interface DailyJobStats {
  jobsToday: number;
  jobsThisWeek: number;
  /** Mean jobs per day across the trend window. */
  avgPerDay: number;
  bestDayThisWeek: { date: string; count: number } | null;
  revenueToday: number;
  profitToday: number;
}

export interface Insights {
  /** Last 8 business weeks, oldest → newest, zero-filled. */
  revenueTrend: WeekPoint[];
  /** Up to the last 6 calendar months with activity, oldest → newest. */
  monthly: MonthPoint[];
  allTime: { jobs: number; revenue: number; profit: number };
  /** Ranked by total profit, not revenue — a $600 job that cost $500 in
   *  tires is worse than a $150 repair, and ranking by revenue hides it. */
  topServices: ServiceStat[];
  topSources: SourceStat[];
  topCities: CityStat[];
  repeat: { total: number; repeat: number; pct: number };
  /** Uncollected jobs bucketed by age. Always all four, in order. */
  unpaidAging: AgingRow[];
  unpaidTotal: number;
  dailyJobs: DailyJobStats;
  /** Gross margin across the window, as a percentage. */
  marginPct: number;
  /** Weekly total cost (job COGS + one-offs + prorated overhead). */
  weeklyExpenseTrend: { weekStart: string; total: number }[];
  /** Jobs profit minus every expense across the trend window. */
  netProfit8w: number;
  cashFlow: CashFlowProjection;
}

const TREND_WEEKS = 8;
const MONTHS_SHOWN = 6;

/** Days between two YYYY-MM-DD dates (a − b), floored, non-negative. */
function daysBetween(a: string, b: string): number {
  const ta = new Date(`${a}T12:00:00`).getTime();
  const tb = new Date(`${b}T12:00:00`).getTime();
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return 0;
  return Math.max(0, Math.floor((ta - tb) / 86_400_000));
}

function bucketFor(ageDays: number): AgingBucket {
  if (ageDays <= 7) return '0-7d';
  if (ageDays <= 30) return '8-30d';
  if (ageDays <= 60) return '31-60d';
  return '60d+';
}

/** The last N business week-start dates, oldest first, ending with the
 *  week containing `today`. */
function recentWeekStarts(today: string, weekStartDay: number | undefined, n: number): string[] {
  const current = getWeekStart(today, weekStartDay);
  const out: string[] = [];
  const d = new Date(`${current}T12:00:00`);
  for (let i = 0; i < n; i++) {
    out.unshift(d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }));
    d.setDate(d.getDate() - 7);
  }
  return out;
}

export function computeInsights(
  jobs: readonly Job[],
  expenses: readonly Expense[],
  settings: Settings,
  today: string,
): Insights {
  const active = jobs.filter((j) => isStatusActive(j.status));
  const weekStarts = recentWeekStarts(today, settings.weekStartDay, TREND_WEEKS);
  const windowStart = weekStarts[0];

  // ── Weekly trend ─────────────────────────────────────────────────
  const weekMap = new Map<string, WeekPoint>(
    weekStarts.map((w) => [w, { weekStart: w, revenue: 0, profit: 0, jobs: 0 }]),
  );
  for (const j of active) {
    const w = getWeekStart(j.date, settings.weekStartDay);
    const point = weekMap.get(w);
    if (!point) continue;
    point.revenue += Number(j.revenue || 0);
    point.profit += jobGrossProfit(j, settings);
    point.jobs += 1;
  }
  const revenueTrend = weekStarts.map((w) => {
    const p = weekMap.get(w)!;
    return { ...p, revenue: r2(p.revenue), profit: r2(p.profit) };
  });

  // ── Monthly ──────────────────────────────────────────────────────
  const monthMap = new Map<string, MonthPoint>();
  for (const j of active) {
    const m = getMonthKey(j.date);
    if (!m) continue;
    const p = monthMap.get(m) ?? { month: m, revenue: 0, profit: 0, count: 0 };
    p.revenue += Number(j.revenue || 0);
    p.profit += jobGrossProfit(j, settings);
    p.count += 1;
    monthMap.set(m, p);
  }
  const monthly = Array.from(monthMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-MONTHS_SHOWN)
    .map((p) => ({ ...p, revenue: r2(p.revenue), profit: r2(p.profit) }));

  // ── All time ─────────────────────────────────────────────────────
  const allTimeRevenue = r2(active.reduce((t, j) => t + Number(j.revenue || 0), 0));
  const allTimeProfit = r2(active.reduce((t, j) => t + jobGrossProfit(j, settings), 0));

  // ── Service / source / city breakdowns ───────────────────────────
  const svc = new Map<string, ServiceStat>();
  const src = new Map<string, SourceStat>();
  const cty = new Map<string, CityStat>();
  for (const j of active) {
    const profit = jobGrossProfit(j, settings);
    const revenue = Number(j.revenue || 0);

    const sKey = j.service || 'Other';
    const s = svc.get(sKey) ?? { service: sKey, revenue: 0, profit: 0, count: 0, avgProfit: 0 };
    s.revenue += revenue; s.profit += profit; s.count += 1;
    svc.set(sKey, s);

    const srcKey = j.source || 'Direct';
    const so = src.get(srcKey) ?? { source: srcKey, revenue: 0, count: 0 };
    so.revenue += revenue; so.count += 1;
    src.set(srcKey, so);

    const cKey = j.area || 'Unknown';
    const c = cty.get(cKey) ?? { city: cKey, revenue: 0, profit: 0, count: 0 };
    c.revenue += revenue; c.profit += profit; c.count += 1;
    cty.set(cKey, c);
  }

  const topServices = Array.from(svc.values())
    .map((s) => ({
      ...s,
      revenue: r2(s.revenue),
      profit: r2(s.profit),
      avgProfit: s.count ? r2(s.profit / s.count) : 0,
    }))
    .sort((a, b) => b.profit - a.profit);

  const topSources = Array.from(src.values())
    .map((s) => ({ ...s, revenue: r2(s.revenue) }))
    .sort((a, b) => b.revenue - a.revenue);

  const topCities = Array.from(cty.values())
    .map((c) => ({ ...c, revenue: r2(c.revenue), profit: r2(c.profit) }))
    .sort((a, b) => b.profit - a.profit);

  // ── Repeat rate ──────────────────────────────────────────────────
  // Counted over identifiable customers only. Anonymous jobs have no
  // identity, so including them would drag the rate down with rows that
  // could never be shown as repeat.
  const perCustomer = new Map<string, number>();
  for (const j of active) {
    const id = customerIdForJob(j);
    if (!id) continue;
    perCustomer.set(id, (perCustomer.get(id) ?? 0) + 1);
  }
  const totalCustomers = perCustomer.size;
  const repeatCustomers = Array.from(perCustomer.values()).filter((n) => n > 1).length;

  // ── Unpaid aging ─────────────────────────────────────────────────
  const buckets: AgingBucket[] = ['0-7d', '8-30d', '31-60d', '60d+'];
  const agingMap = new Map<AgingBucket, AgingRow>(
    buckets.map((b) => [b, { bucket: b, count: 0, total: 0 }]),
  );
  let unpaidTotal = 0;
  for (const j of jobs) {
    if (!isStatusUncollected(j.status)) continue;
    const row = agingMap.get(bucketFor(daysBetween(today, j.date)))!;
    row.count += 1;
    row.total += Number(j.revenue || 0);
    unpaidTotal += Number(j.revenue || 0);
  }
  const unpaidAging = buckets.map((b) => {
    const r = agingMap.get(b)!;
    return { ...r, total: r2(r.total) };
  });

  // ── Today / this week ────────────────────────────────────────────
  const todayJobs = active.filter((j) => j.date === today);
  const thisWeekStart = getWeekStart(today, settings.weekStartDay);
  const thisWeekJobs = active.filter((j) => getWeekStart(j.date, settings.weekStartDay) === thisWeekStart);

  const perDay = new Map<string, number>();
  for (const j of thisWeekJobs) perDay.set(j.date, (perDay.get(j.date) ?? 0) + 1);
  let bestDayThisWeek: { date: string; count: number } | null = null;
  for (const [date, count] of perDay) {
    if (!bestDayThisWeek || count > bestDayThisWeek.count) bestDayThisWeek = { date, count };
  }

  const windowJobs = active.filter((j) => j.date >= windowStart);

  const dailyJobs: DailyJobStats = {
    jobsToday: todayJobs.length,
    jobsThisWeek: thisWeekJobs.length,
    avgPerDay: r2(windowJobs.length / (TREND_WEEKS * 7)),
    bestDayThisWeek,
    revenueToday: r2(todayJobs.reduce((t, j) => t + Number(j.revenue || 0), 0)),
    profitToday: r2(todayJobs.reduce((t, j) => t + jobGrossProfit(j, settings), 0)),
  };

  // ── Margin ───────────────────────────────────────────────────────
  const windowRevenue = windowJobs.reduce((t, j) => t + Number(j.revenue || 0), 0);
  const windowProfit = windowJobs.reduce((t, j) => t + jobGrossProfit(j, settings), 0);
  const marginPct = windowRevenue > 0 ? r2((windowProfit / windowRevenue) * 100) : 0;

  // ── Expenses across the window ───────────────────────────────────
  const monthlyRecurringBurden = monthlyFixed(settings);
  const weeklyRecurring = monthlyRecurringBurden / WEEKS_PER_MONTH;

  const expenseByWeek = new Map<string, number>(weekStarts.map((w) => [w, 0]));
  let windowOneOff = 0;
  for (const e of expenses) {
    const w = getWeekStart(e.date || today, settings.weekStartDay);
    if (!expenseByWeek.has(w)) continue;
    expenseByWeek.set(w, (expenseByWeek.get(w) ?? 0) + Number(e.amount || 0));
    windowOneOff += Number(e.amount || 0);
  }

  const weeklyExpenseTrend = weekStarts.map((w) => {
    const point = weekMap.get(w)!;
    const cogs = point.revenue - point.profit;
    return { weekStart: w, total: r2(cogs + (expenseByWeek.get(w) ?? 0) + weeklyRecurring) };
  });

  const netProfit8w = r2(windowProfit - windowOneOff - weeklyRecurring * TREND_WEEKS);

  const cashFlow = projectCashFlow({
    avgWeeklyRevenue: windowRevenue / TREND_WEEKS,
    avgWeeklyJobCogs: (windowRevenue - windowProfit) / TREND_WEEKS,
    avgWeeklyNonRecurringExpense: windowOneOff / TREND_WEEKS,
    monthlyRecurringBurden,
    basisWeeks: TREND_WEEKS,
  });

  return {
    revenueTrend,
    monthly,
    allTime: {
      jobs: active.filter((j) => isStatusPaid(j.status)).length,
      revenue: allTimeRevenue,
      profit: allTimeProfit,
    },
    topServices,
    topSources,
    topCities,
    repeat: {
      total: totalCustomers,
      repeat: repeatCustomers,
      pct: totalCustomers > 0 ? Math.round((repeatCustomers / totalCustomers) * 100) : 0,
    },
    unpaidAging,
    unpaidTotal: r2(unpaidTotal),
    dailyJobs,
    marginPct,
    weeklyExpenseTrend,
    netProfit8w,
    cashFlow,
  };
}
