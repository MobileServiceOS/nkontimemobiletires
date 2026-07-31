// src/lib/week.ts
// ═══════════════════════════════════════════════════════════════════
//  Week / month bucketing and the roll-ups built on them.
//
//  The business week does not start on Sunday — it starts on whatever
//  weekStartDay Settings says (Friday by default, matching how N&K pays
//  out). Every "this week" number in the app funnels through
//  getWeekStart() so the dashboard, history grouping and payouts can
//  never disagree about which week a job belongs to.
//
//  Dates are parsed at T12:00:00 local noon on purpose: a bare
//  "YYYY-MM-DD" is parsed as UTC midnight, which lands on the previous
//  day once shifted to Eastern time and silently files Friday's jobs
//  under Thursday.
// ═══════════════════════════════════════════════════════════════════

import { r2 } from '@/lib/format';
import { isStatusActive } from '@/lib/jobStatus';
import { jobDirectCost, monthlyFixed } from '@/lib/pricing';
import type { Job, Settings } from '@/types';

const TZ = 'America/New_York';

/** The date the containing business week began. `startDay`: 0=Sun … 6=Sat,
 *  defaulting to Friday for parity with historical data. */
export function getWeekStart(d: string, startDay?: number | string | null): string {
  const sd = startDay == null || startDay === '' ? 5 : ((Number(startDay) % 7) + 7) % 7;
  const dt = new Date(`${d}T12:00:00`);
  const day = dt.getDay();
  const back = (day - sd + 7) % 7;
  dt.setDate(dt.getDate() - back);
  return dt.toLocaleDateString('en-CA', { timeZone: TZ });
}

/**
 * "Jul 25 – Jul 31, 2026"
 *
 * The year comes straight from a year-only format. The pre-refactor code
 * did `.toLocaleDateString(…, { year: 'numeric' }).split('/')[2]`, but a
 * year-only format returns "2026" with no slashes — so the split yielded
 * undefined and every week header read "… , UNDEFINED" on History and
 * Payouts. Fixed here rather than carried over.
 */
export function weekLabel(s: string): string {
  const d = new Date(`${s}T12:00:00`);
  const e = new Date(d);
  e.setDate(e.getDate() + 6);
  const f = (dt: Date) => dt.toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' });
  return `${f(d)} – ${f(e)}, ${e.toLocaleDateString('en-US', { timeZone: TZ, year: 'numeric' })}`;
}

/** The upcoming payout day. On a Friday this returns NEXT Friday, not today. */
export function nextFriday(): string {
  const now = new Date();
  const dayStr = now.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short' });
  const dm: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const day = dm[dayStr.slice(0, 3)];
  const offset = day === 5 ? 7 : (5 - day + 7) % 7;
  const fri = new Date(now);
  fri.setDate(fri.getDate() + offset);
  return fri.toLocaleDateString('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' });
}

const byDateDesc = (a: Job, b: Job) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id);

/** Jobs grouped into [weekStart, jobs] pairs, newest week first. */
export function groupByWeek(jobs: Job[], startDay?: number | string | null): [string, Job[]][] {
  const map: Record<string, Job[]> = {};
  [...(jobs || [])].sort(byDateDesc).forEach((j) => {
    const k = getWeekStart(j.date, startDay);
    if (!map[k]) map[k] = [];
    map[k].push(j);
  });
  return Object.entries(map).sort((a, b) => b[0].localeCompare(a[0]));
}

export const getMonthKey = (d: string): string => String(d || '').slice(0, 7);

export function monthLabel(key: string): string {
  const [y, m] = String(key || '').split('-');
  if (!y || !m) return key || '';
  const dt = new Date(Number(y), Number(m) - 1, 1);
  return dt.toLocaleDateString('en-US', { timeZone: TZ, month: 'long', year: 'numeric' });
}

export function groupByMonth(jobs: Job[]): [string, Job[]][] {
  const map: Record<string, Job[]> = {};
  [...(jobs || [])].sort(byDateDesc).forEach((j) => {
    const k = getMonthKey(j.date);
    if (!k) return;
    if (!map[k]) map[k] = [];
    map[k].push(j);
  });
  return Object.entries(map).sort((a, b) => b[0].localeCompare(a[0]));
}

export interface WeekSummary {
  revenue: number;
  directCosts: number;
  grossProfit: number;
  net: number;
  fixed: number;
}

/** Week roll-up. Cancelled AND scheduled jobs are excluded — one was
 *  never money, the other is not money yet. */
export function weekSummary(weekJobs: Job[], s: Partial<Settings>): WeekSummary {
  const all = Array.isArray(weekJobs) ? weekJobs : [];
  const jobs = all.filter((j) => isStatusActive(j.status));
  const revenue = r2(jobs.reduce((t, j) => t + Number(j.revenue || 0), 0));
  const directCosts = r2(jobs.reduce((t, j) => t + jobDirectCost(j, s), 0));
  const grossProfit = r2(revenue - directCosts);
  // Fixed overhead is a monthly figure — it is applied at the month level
  // and in Payouts, not double-counted inside each week's gross.
  return { revenue, directCosts, grossProfit, net: grossProfit, fixed: 0 };
}

export interface MonthSummary {
  revenue: number;
  tireCosts: number;
  miscCosts: number;
  travelCosts: number;
  directCosts: number;
  grossProfit: number;
  fixed: number;
  net: number;
}

/** Month roll-up, with costs itemized and fixed overhead subtracted. */
export function monthSummary(monthJobs: Job[], s: Partial<Settings>): MonthSummary {
  const all = Array.isArray(monthJobs) ? monthJobs : [];
  const jobs = all.filter((j) => isStatusActive(j.status));
  const revenue = r2(jobs.reduce((t, j) => t + Number(j.revenue || 0), 0));
  const tireCosts = r2(jobs.reduce((t, j) => t + Number(j.tireCost || 0), 0));
  const miscCosts = r2(jobs.reduce((t, j) => t + Number(j.miscCost || 0), 0));
  const travelCosts = r2(jobs.reduce((t, j) => t + Number(j.miles || 0) * Number(s.costPerMile || 0.65), 0));
  const directCosts = r2(tireCosts + miscCosts + travelCosts);
  const grossProfit = r2(revenue - directCosts);
  const fixed = monthlyFixed(s);
  const net = r2(grossProfit - fixed);
  return { revenue, tireCosts, miscCosts, travelCosts, directCosts, grossProfit, fixed, net };
}
