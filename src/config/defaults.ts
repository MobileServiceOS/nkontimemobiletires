// src/config/defaults.ts
// ═══════════════════════════════════════════════════════════════════
//  Default pricing rules and the shape of a blank job.
//
//  DEFAULT_SETTINGS is both the first-run seed AND the fallback layer
//  merged under whatever Firestore returns, so a settings doc written by
//  an older build that lacks a newer field still resolves to a usable
//  number instead of undefined. Every pricing helper reads through these
//  defaults for exactly that reason.
// ═══════════════════════════════════════════════════════════════════

import { TODAY } from '@/lib/format';
import type { JobForm, QtyTier, ServiceRule, Settings, VehicleRule } from '@/types';

export const DEFAULT_SERVICE_PRICING: Record<string, ServiceRule> = {
  'Flat Tire Repair': { enabled: true, basePrice: 90, minProfit: 90 },
  'Plug & Patch Repair': { enabled: true, basePrice: 90, minProfit: 80 },
  'Tire Replacement': { enabled: true, basePrice: 120, minProfit: 120 },
  'Tire Installation': { enabled: true, basePrice: 120, minProfit: 120 },
  'Mobile Mount & Balance': { enabled: true, basePrice: 120, minProfit: 100 },
  'Tire Rotation': { enabled: true, basePrice: 80, minProfit: 60 },
  'Mobile Tire Service': { enabled: true, basePrice: 150, minProfit: 110 },
  'Roadside Assistance': { enabled: true, basePrice: 100, minProfit: 70 },
  'Spare Tire Change': { enabled: true, basePrice: 95, minProfit: 70 },
  'Jump Start': { enabled: true, basePrice: 85, minProfit: 60 },
  'Fuel Delivery': { enabled: true, basePrice: 95, minProfit: 65 },
  'Lockout Service': { enabled: true, basePrice: 90, minProfit: 65 },
  'Tractor-Trailer Service': { enabled: true, basePrice: 350, minProfit: 350 },
  'Commercial / Fleet Service': { enabled: true, basePrice: 300, minProfit: 240 },
  'Semi-Truck Tire Service': { enabled: true, basePrice: 350, minProfit: 280 },
  'RV Tire Service': { enabled: true, basePrice: 200, minProfit: 160 },
  Other: { enabled: true, basePrice: 100, minProfit: 80 },
};

export const DEFAULT_VEHICLE_PRICING: Record<string, VehicleRule> = {
  Car: { addOnProfit: 0 },
  'SUV / Truck': { addOnProfit: 20 },
  'Semi-Truck': { addOnProfit: 225 },
  'Tractor-Trailer': { addOnProfit: 300 },
  'RV / Motorhome': { addOnProfit: 60 },
};

/** Target profit when N&K supplies the tires. */
export const DEFAULT_REPLACEMENT_TIER: QtyTier = { 1: 120, 2: 220, 3: 320, 4: 400, extra: 100 };

/** Flat install rate when the customer brings their own tires. */
export const DEFAULT_INSTALL_FLAT_TIER: QtyTier = { 1: 90, 2: 140, 3: 190, 4: 220, extra: 30 };

export const DEFAULT_SETTINGS: Settings = {
  businessName: 'N & K On Time Mobile Tires LLC',
  ownerName: 'Owner',
  userRole: 'owner',
  weekStartDay: 5,
  weeklyGoal: 1200,
  taxRate: 25,
  repairTarget: 90,
  replacementTarget: 110,
  skipThreshold: 70,
  riskyMiles: 25,
  costPerMile: 0.65,
  defaultTargetProfit: 100,
  googleReviewUrl: '',
  servicePricing: DEFAULT_SERVICE_PRICING,
  vehiclePricing: DEFAULT_VEHICLE_PRICING,
  replacementTier: DEFAULT_REPLACEMENT_TIER,
  installFlatTier: DEFAULT_INSTALL_FLAT_TIER,
  expenses: [
    { id: 'e1', name: 'Van Insurance', amount: 434, active: true },
    { id: 'e2', name: 'Marketing', amount: 599, active: true },
    { id: 'e3', name: 'Google PPC', amount: 750, active: true },
    { id: 'e4', name: 'Phone Bill', amount: 250, active: true },
    { id: 'e5', name: 'Storage', amount: 160, active: true },
    { id: 'e6', name: 'Equipment Payment', amount: 232.37, active: true },
  ],
};

/** A blank Add Job form. Numeric fields start as "" so the inputs render
 *  empty rather than showing a spurious 0 the operator has to clear. */
export const EMPTY_JOB = (): JobForm => ({
  id: '',
  date: TODAY(),
  startTime: '',
  service: 'Flat Tire Repair',
  vehicleType: 'Car',
  area: 'Lauderhill',
  payment: 'Cash',
  status: 'Completed',
  source: 'Google',
  customerName: '',
  customerPhone: '',
  tireSize: '',
  qty: 1,
  revenue: '',
  tireCost: '',
  miscCost: '',
  miles: '',
  note: '',
  emergency: false,
  lateNight: false,
  highway: false,
  weekend: false,
  tireSource: 'Inventory',
  tireBrand: '',
  tireModel: '',
  tireVendor: '',
  saveToInventory: false,
  inventoryItemId: '',
  inventoryDeducted: false,
  inventoryShortfall: 0,
});
