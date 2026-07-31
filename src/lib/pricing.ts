// src/lib/pricing.ts
// ═══════════════════════════════════════════════════════════════════
//  The quoting engine — the one place a price is decided.
//
//  Shape of a quote:
//    direct cost  = tires (× qty) + misc + travel
//    target profit= flat-rate tier OR per-service minimum, + vehicle add-on
//    premiums     = urgency flags + a distance band
//    suggested    = (direct cost + target + premiums), rounded up to $5
//
//  Two rules exist because the money works differently, not as special
//  cases: when the CUSTOMER supplies the tires there is no tire cost to
//  recover, so the job is priced as flat-rate labor; when N&K supplies
//  them the tier is profit ON TOP of the tire cost. Getting these
//  backwards is the difference between a $220 job and a $90 one.
// ═══════════════════════════════════════════════════════════════════

import {
  DEFAULT_INSTALL_FLAT_TIER, DEFAULT_REPLACEMENT_TIER,
  DEFAULT_SERVICE_PRICING, DEFAULT_VEHICLE_PRICING,
} from '@/config/defaults';
import { r2 } from '@/lib/format';
import type {
  DecisionType, Expense, Job, PricingResult, QtyTier, QuotableJob, ServiceRule, Settings,
} from '@/types';

/** Services where tires or materials are part of the job. */
export const isTireMaterialService = (svc: unknown): boolean =>
  /replacement|installation|mount.*balance/i.test(String(svc || ''));

/** Customer brought their own tires and we are only fitting them. */
export const isCustomerSuppliedInstall = (j: QuotableJob | null | undefined): boolean =>
  /installation|mount.*balance/i.test(String((j && j.service) || '')) &&
  String((j && j.tireSource) || '') === 'Customer supplied';

/** We are supplying the tires — tier profit stacks on top of tire cost. */
export const isWeSupplyTireJob = (j: QuotableJob | null | undefined): boolean => {
  if (!j) return false;
  if (!isTireMaterialService(j.service)) return false;
  if (isCustomerSuppliedInstall(j)) return false;
  return true;
};

/** Look up a tier price by tire count; beyond 4, charge the 4-tire price
 *  plus `extra` per additional tire. */
function tierTotal(qty: unknown, tier: QtyTier, fallback: QtyTier): number {
  const t = tier || fallback;
  const n = Number(qty);
  const q = Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
  if (t[q] != null) return Number(t[q]);
  const four = Number(t[4] ?? fallback[4]);
  const extra = Number(t.extra != null ? t.extra : fallback.extra);
  return four + (q - 4) * extra;
}

export const installFlatTotal = (qty: unknown, settings?: Partial<Settings>): number =>
  tierTotal(qty, settings?.installFlatTier as QtyTier, DEFAULT_INSTALL_FLAT_TIER);

export const replacementTierTotal = (qty: unknown, settings?: Partial<Settings>): number =>
  tierTotal(qty, settings?.replacementTier as QtyTier, DEFAULT_REPLACEMENT_TIER);

/** Distance band premium. Banded rather than per-mile because the cost of
 *  a far job is mostly the round trip and the lost slot, not the fuel. */
export function distancePremium(miles: unknown): number {
  const m = Number(miles || 0);
  if (m <= 10) return 0;
  if (m <= 25) return 15;
  return 35;
}

/** Urgency and difficulty premiums, in dollars. */
export function premiums(j: QuotableJob | null | undefined): number {
  if (!j) return 0;
  let p = 0;
  if (j.emergency) p += 20;
  if (j.lateNight) p += 20;
  if (j.highway) p += 15;
  if (j.weekend) p += 10;
  if (j.difficulty === 'medium') p += 15;
  if (j.difficulty === 'high') p += 30;
  return p;
}

export function getServicePricing(service: string | undefined, s?: Partial<Settings>): ServiceRule {
  const sp = s?.servicePricing || DEFAULT_SERVICE_PRICING;
  const key = service || '';
  return sp[key] || DEFAULT_SERVICE_PRICING[key] || { enabled: true, basePrice: 90, minProfit: 60 };
}

export function getVehicleAddOn(vehicleType: string | undefined, s?: Partial<Settings>): number {
  const vp = s?.vehiclePricing || DEFAULT_VEHICLE_PRICING;
  const key = vehicleType || '';
  const v = vp[key] || DEFAULT_VEHICLE_PRICING[key] || { addOnProfit: 0 };
  return Number(v.addOnProfit || 0);
}

/**
 * Price a job. Pure — same inputs always give the same quote, so both the
 * dashboard's Quick Quote and the Add Job screen show identical numbers.
 */
export function calculateJobPricing(job: QuotableJob, settings?: Partial<Settings>): PricingResult {
  const s = settings || {};
  const j = job || {};
  const costPerMile = Math.max(0, Number(s.costPerMile || 0.65));

  const miles = Math.max(0, Number(j.miles || 0));
  const qty = Math.max(1, Number(j.qty || 1));
  // Customer-supplied tires cost us nothing, however the field was filled in.
  const tireCost = isCustomerSuppliedInstall(j) ? 0 : Math.max(0, Number(j.tireCost || 0)) * qty;
  const miscCost = Math.max(0, Number(j.miscCost || 0));
  // A sub-mile hop is treated as free travel — charging $0.65 for a job
  // around the corner is noise the operator has to mentally subtract.
  const trivialDistance = miles <= 1;
  const travelCost = trivialDistance ? 0 : r2(miles * costPerMile);
  const directCost = r2(tireCost + miscCost + travelCost);
  const revenue = Math.max(0, Number(j.revenue || 0));
  const actualProfit = r2(revenue - directCost);

  const svcRule = getServicePricing(j.service, s);
  const vehicleAdd = Math.max(0, getVehicleAddOn(j.vehicleType, s));
  const baseTarget =
    svcRule && svcRule.minProfit != null && !isNaN(Number(svcRule.minProfit))
      ? Number(svcRule.minProfit)
      : Number(s.defaultTargetProfit || 100);

  const isFlatInstall = isCustomerSuppliedInstall(j);
  const isWeSupply = isWeSupplyTireJob(j);

  let targetProfit: number;
  if (isFlatInstall) {
    targetProfit = installFlatTotal(qty, s) + vehicleAdd;
  } else if (isWeSupply) {
    targetProfit = replacementTierTotal(qty, s) + vehicleAdd;
  } else {
    targetProfit = baseTarget + vehicleAdd;
  }

  const distanceAdj = distancePremium(miles);
  const urgencyBase = premiums(j);
  const urgencyPremium = urgencyBase + distanceAdj;

  const raw = directCost + targetProfit + urgencyPremium;
  const suggestedPrice = Math.ceil(raw / 5) * 5;
  const premiumPrice = Math.ceil((suggestedPrice + 20) / 5) * 5;

  const skip = Number(s.skipThreshold || 70);
  let decisionLabel = 'Take it';
  let decisionType: DecisionType = 'take';
  if (isTireMaterialService(j.service) && j.tireSource === 'Bought for this job' && tireCost <= 0) {
    // Priced as if the tires were free — the quote is wrong until this is filled in.
    decisionLabel = 'Missing tire cost';
    decisionType = 'missing';
  } else if (revenue > 0 && actualProfit < skip) {
    decisionLabel = 'Low margin — increase price';
    decisionType = 'low';
  } else if (distanceAdj >= 35) {
    decisionLabel = 'High distance — premium applied';
    decisionType = 'distance';
  } else if (revenue > 0 && actualProfit >= skip + 40) {
    decisionLabel = 'Strong profit — take it';
    decisionType = 'strong';
  } else if (revenue === 0) {
    decisionLabel = 'Estimated price';
    decisionType = 'estimate';
  }

  return {
    revenue, tireCost, miscCost, travelCost, directCost,
    targetProfit, urgencyPremium, distanceAdj, baseTarget, vehicleAdd,
    suggestedPrice, premiumPrice, actualProfit,
    decisionLabel, decisionType,
  };
}

export const suggestedPrice = (j: QuotableJob, s?: Partial<Settings>): number =>
  calculateJobPricing(j, s).suggestedPrice;

// ── Per-job money ──────────────────────────────────────────────────────

/** What the job cost us out of pocket: tires + misc + mileage. */
export const jobDirectCost = (j: Partial<Job>, s: Partial<Settings>): number =>
  r2(Number(j.miles || 0) * Number(s.costPerMile || 0.65) + Number(j.tireCost || 0) + Number(j.miscCost || 0));

export const jobGrossProfit = (j: Partial<Job>, s: Partial<Settings>): number =>
  r2(Number(j.revenue || 0) - jobDirectCost(j, s));

/** Monthly overhead spread across a week (× 12 months ÷ 52 weeks). */
export const weeklyFixed = (s: Partial<Settings>): number => {
  const exps = Array.isArray(s.expenses) ? s.expenses : [];
  return r2((exps.filter((e) => e.active).reduce((t, e) => t + Number(e.amount || 0), 0) * 12) / 52);
};

export const monthlyFixed = (s: Partial<Settings>): number => {
  const exps = Array.isArray(s.expenses) ? s.expenses : [];
  return exps.filter((e) => e.active).reduce((t, e) => t + Number(e.amount || 0), 0);
};

export type { Expense };
