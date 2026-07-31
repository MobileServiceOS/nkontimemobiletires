// src/lib/customers.ts
// ═══════════════════════════════════════════════════════════════════
//  Customer records, DERIVED from job history.
//
//  Mobile Service OS keeps a separate `customers` collection kept in
//  step with jobs by Cloud Function rollups, backfill migrations, and
//  transactional upserts. It needs that: many operators writing
//  concurrently, tens of thousands of customers, caller-ID lookups from
//  outside the app.
//
//  N&K is one operator with every job already on the device. Deriving
//  customers from jobs instead means: no migration, no rollup drift, no
//  double-write to keep consistent, and it works offline — the same
//  reasons the rest of this app is local-first. Editing a job's name or
//  phone is immediately reflected, which a stored rollup would get wrong
//  until something re-ran.
//
//  Only what CANNOT be derived is stored: notes, tags, gate codes,
//  preferred payment. Those live in `nk_customers` as CustomerOverride.
//
//  Identity is the normalized phone. Without one, the lower-cased name is
//  used, so walk-up jobs with no number still group per person rather
//  than collapsing into one giant "no phone" customer.
// ═══════════════════════════════════════════════════════════════════

import {
  deriveCustomerStatus, deriveVipTier, mode,
} from '@/lib/customerInsights';
import { TODAY, r2 } from '@/lib/format';
import { isStatusActive, isStatusScheduled } from '@/lib/jobStatus';
import { normalizePhone } from '@/lib/phone';
import { jobGrossProfit } from '@/lib/pricing';
import type { Customer, CustomerOverride, Job, Settings } from '@/types';

/** Stable id for a job's customer, or '' when the job names nobody. */
export function customerIdForJob(job: Pick<Job, 'customerPhone' | 'customerName'>): string {
  const phone = normalizePhone(job.customerPhone || '');
  if (phone.valid) return `p_${phone.digits}`;
  const name = String(job.customerName || '').trim().toLowerCase();
  if (!name) return '';
  return `n_${name.replace(/\s+/g, '-')}`;
}

const daysBetween = (a: string, b: string): number => {
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return Infinity;
  return Math.round((ta - tb) / 86_400_000);
};

/**
 * Build the customer directory.
 *
 * Cancelled and scheduled jobs are excluded from money and counts — one
 * was never revenue, the other has not happened. A customer whose only
 * job is either still appears: they are someone who called.
 */
export function deriveCustomers(
  jobs: readonly Job[],
  overrides: readonly CustomerOverride[],
  settings: Partial<Settings>,
): Customer[] {
  const overrideById = new Map(overrides.map((o) => [o.id, o]));
  const byId = new Map<string, Job[]>();

  for (const j of jobs) {
    const id = customerIdForJob(j);
    if (!id) continue;
    const list = byId.get(id);
    if (list) list.push(j);
    else byId.set(id, [j]);
  }

  const today = TODAY();
  const out: Customer[] = [];

  for (const [id, all] of byId) {
    // Newest first — the most recent job is the best source for the
    // customer's current name, phone spelling, and vehicle.
    const sorted = all.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
    const counted = sorted.filter((j) => isStatusActive(j.status));
    const latest = sorted[0];
    const ov = overrideById.get(id);

    const rawPhone = sorted.find((j) => j.customerPhone)?.customerPhone || '';
    const phone = normalizePhone(rawPhone);

    const lifetimeRevenue = r2(counted.reduce((t, j) => t + Number(j.revenue || 0), 0));
    const lifetimeProfit = r2(counted.reduce((t, j) => t + jobGrossProfit(j, settings), 0));

    // Dates come from COMPLETED work only. Falling back to the newest job
    // of any kind would let a booking dated next month read as "last
    // seen", sorting someone who has never been serviced above every
    // real customer.
    const dates = counted.map((j) => j.date).filter(Boolean).sort();
    const firstJobAt = dates[0] || '';
    const lastJobAt = dates[dates.length - 1] || '';

    // Average gap across the whole span rather than a mean of gaps —
    // same number, and it does not blow up on same-day repeat visits.
    const avgDaysBetweenJobs = dates.length >= 2
      ? Math.round(daysBetween(lastJobAt, firstJobAt) / (dates.length - 1))
      : null;

    out.push({
      id,
      name: ov?.name?.trim()
        || sorted.find((j) => j.customerName?.trim())?.customerName?.trim()
        || (phone.valid ? phone.formatted : 'Unnamed customer'),
      phone: rawPhone,
      phoneDisplay: phone.valid ? phone.formatted : rawPhone,
      companyName: ov?.companyName,
      email: ov?.email,
      addressLine: ov?.addressLine,
      note: ov?.note,
      tags: ov?.tags ?? [],
      gateCode: ov?.gateCode,
      apartmentNumber: ov?.apartmentNumber,
      wheelLockKeyLocation: ov?.wheelLockKeyLocation,
      tpmsNotes: ov?.tpmsNotes,
      preferredPaymentMethod: ov?.preferredPaymentMethod,

      jobCount: counted.length,
      scheduledCount: sorted.filter((j) => isStatusScheduled(j.status)).length,
      lifetimeRevenue,
      lifetimeProfit,
      firstJobAt,
      lastJobAt,
      daysSinceLastJob: lastJobAt ? daysBetween(today, lastJobAt) : Infinity,
      avgDaysBetweenJobs,

      usualCity: mode(counted.map((j) => j.area)),
      usualService: mode(counted.map((j) => j.service)),
      usualTireSize: mode(counted.map((j) => j.tireSize)),
      usualVehicleType: mode(counted.map((j) => j.vehicleType)),
      vehicleMakeModel: ov?.vehicleMakeModel,

      vipTier: deriveVipTier(lifetimeRevenue),
      status: deriveCustomerStatus({ lastJobAt: lastJobAt ? `${lastJobAt}T00:00:00Z` : undefined }),
      jobs: sorted,
    });
  }

  // Most recently serviced first. Customers with no completed work have
  // an empty lastJobAt and so sort to the end, which is right: a booking
  // is not a relationship yet.
  return out.sort((a, b) => b.lastJobAt.localeCompare(a.lastJobAt));
}

/** Find one customer by the phone typed into the job form. */
export function lookupCustomerByPhone(
  customers: readonly Customer[],
  rawPhone: string,
): Customer | null {
  const n = normalizePhone(rawPhone || '');
  if (!n.valid) return null;
  return customers.find((c) => c.id === `p_${n.digits}`) ?? null;
}

/**
 * Overdue against their OWN rhythm: past their average gap plus a third,
 * and at least 45 days quiet.
 *
 * A fixed threshold gets this wrong in both directions — a customer who
 * comes every three weeks is not lost at day 30, and one who comes
 * annually should not be chased in month four. Customers with a single
 * visit have no rhythm to measure, so they fall back to six months.
 */
export function isDueForContact(c: Pick<Customer, 'jobCount' | 'daysSinceLastJob' | 'avgDaysBetweenJobs'>): boolean {
  if (c.jobCount === 0 || !Number.isFinite(c.daysSinceLastJob)) return false;
  if (c.avgDaysBetweenJobs == null) return c.daysSinceLastJob >= 180;
  return c.daysSinceLastJob >= Math.max(45, c.avgDaysBetweenJobs * 1.33);
}

export type CustomerSort = 'recent' | 'value' | 'visits' | 'name';

export function sortCustomers(list: Customer[], by: CustomerSort): Customer[] {
  const out = list.slice();
  switch (by) {
    case 'value': return out.sort((a, b) => b.lifetimeRevenue - a.lifetimeRevenue);
    case 'visits': return out.sort((a, b) => b.jobCount - a.jobCount);
    case 'name': return out.sort((a, b) => a.name.localeCompare(b.name));
    default: return out.sort((a, b) => b.lastJobAt.localeCompare(a.lastJobAt));
  }
}
