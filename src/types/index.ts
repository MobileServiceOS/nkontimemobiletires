// src/types/index.ts
// ═══════════════════════════════════════════════════════════════════
//  Domain model for the N&K tracker.
//
//  These shapes mirror what actually lives in Firestore today, NOT an
//  idealized schema — `nk_jobs`, `nk_inventory`, `nk_expenses` and the
//  single `nk_settings/main` doc are all live business data. Fields are
//  widened (string | number) only where the running app genuinely stores
//  both, e.g. an in-progress form field holds the raw input string until
//  it is sanitized on save.
// ═══════════════════════════════════════════════════════════════════

/** Part of an item's qty earmarked for upcoming work. `availableQty` is
 *  derived as qty − sum(reservations), so a reserved tire still shows in
 *  stock but cannot be promised to a second customer. */
export interface ReservedSlot {
  id: string;
  qty: number;
  /** Free-text note — usually the customer or job it is held for. */
  label?: string;
  createdAt: string;
}

/** A tire size / condition line in the stock list. */
export interface InventoryItem {
  id: string;
  size: string;
  brand: string;
  model: string;
  /** Normalized on write to exactly "New" | "Used". */
  condition: string;
  qty: number;
  cost: number;
  sellPrice: number;
  notes: string;
  location: string;
  treadDepth: string;
  dotCode: string;
  createdAt: number;
  /** Restock threshold — at or below this, the size is flagged to reorder.
   *  Defaults to 1 when unset. */
  reorderPoint?: number;
  /** Qty held for upcoming work. Absent when nothing is reserved. */
  reservations?: ReservedSlot[];
}

/** One step of an inventory draw-down recorded on a job, so deleting the
 *  job can put the tires back exactly where they came from. */
export interface InventoryDeduction {
  id: string;
  size: string;
  condition: string;
  before: number;
  deducted: number;
  after: number;
}

export interface DeductionPlan {
  plan: InventoryDeduction[];
  totalDeducted: number;
  shortfall: number;
}

/** A completed / logged job. */
export interface Job {
  id: string;
  /** ISO date, YYYY-MM-DD, in America/New_York. */
  date: string;
  /** 24h HH:MM, or "" when not recorded. */
  startTime: string;
  service: string;
  vehicleType: string;
  /** Service city. Named `area` for backward compatibility with stored docs. */
  area: string;
  /** Payment method — free text from PAYMENT_OPTIONS. */
  payment: string;
  status: string;
  source: string;
  customerName: string;
  customerPhone: string;
  tireSize: string;
  qty: number;
  revenue: number;
  tireCost: number;
  miscCost: number;
  miles: number;
  note: string;
  emergency: boolean;
  lateNight: boolean;
  highway: boolean;
  weekend: boolean;
  tireSource: TireSource;
  tireBrand: string;
  tireModel: string;
  tireVendor: string;
  saveToInventory: boolean;
  inventoryItemId: string;
  inventoryDeducted: boolean;
  inventoryDeductions: InventoryDeduction[] | null;
  inventoryShortfall: number;
  inventoryUsed: Record<string, unknown> | null;
  /** Optional manual difficulty premium — read by premiums(). */
  difficulty?: string;
}

export type TireSource = 'Inventory' | 'Bought for this job' | 'Customer supplied';

/** The Add Job / Quick Quote form. Numeric fields hold the raw input string
 *  while the user is typing; sanitizeJob() coerces them on save. */
export type JobForm = Omit<
  Job,
  'qty' | 'revenue' | 'tireCost' | 'miscCost' | 'miles' | 'inventoryDeductions' | 'inventoryUsed'
> & {
  qty: number | string;
  revenue: number | string;
  tireCost: number | string;
  miscCost: number | string;
  miles: number | string;
  inventoryDeductions?: InventoryDeduction[] | null;
  inventoryUsed?: Record<string, unknown> | null;
};

/** The subset of a job the Quick Quote widget prices. */
export type QuotableJob = Partial<
  Pick<
    JobForm,
    | 'service' | 'vehicleType' | 'tireSource' | 'miles' | 'qty'
    | 'tireCost' | 'miscCost' | 'revenue'
    | 'emergency' | 'lateNight' | 'highway' | 'weekend' | 'difficulty'
  >
>;

/** An ad-hoc expense logged on the Expenses tab (distinct from the
 *  recurring fixed expenses stored inside Settings). */
export interface Expense {
  id: string;
  name: string;
  amount: number;
  date: string;
}

/** A recurring monthly overhead line, stored on the settings doc. */
export interface FixedExpense {
  id: string;
  name: string;
  amount: number;
  active: boolean;
}

export interface ServiceRule {
  enabled: boolean;
  basePrice: number;
  minProfit: number;
}

export interface VehicleRule {
  addOnProfit: number;
}

/** Target profit by tire count, with `extra` charged per tire beyond 4. */
export interface QtyTier {
  1: number;
  2: number;
  3: number;
  4: number;
  extra: number;
  [k: string]: number;
}

export type UserRole = 'owner' | 'tech';

export interface Settings {
  businessName: string;
  ownerName: string;
  /** 'owner' has full access; 'tech' cannot edit pricing rules. */
  userRole: UserRole;
  /** 0=Sun … 6=Sat. First day of the business week. */
  weekStartDay: number;
  weeklyGoal: number;
  taxRate: number;
  repairTarget: number;
  replacementTarget: number;
  skipThreshold: number;
  riskyMiles: number;
  costPerMile: number;
  defaultTargetProfit: number;
  googleReviewUrl: string;
  servicePricing: Record<string, ServiceRule>;
  vehiclePricing: Record<string, VehicleRule>;
  replacementTier: QtyTier;
  installFlatTier: QtyTier;
  expenses: FixedExpense[];
}

/** Result of calculateJobPricing() — every number the quote UI displays. */
export interface PricingResult {
  revenue: number;
  tireCost: number;
  miscCost: number;
  travelCost: number;
  directCost: number;
  targetProfit: number;
  urgencyPremium: number;
  distanceAdj: number;
  baseTarget: number;
  vehicleAdd: number;
  suggestedPrice: number;
  premiumPrice: number;
  actualProfit: number;
  decisionLabel: string;
  decisionType: DecisionType;
}

export type DecisionType = 'take' | 'low' | 'missing' | 'distance' | 'strong' | 'estimate' | 'loss';

/**
 * The operator-editable half of a customer — the facts that cannot be
 * derived from job history. Stored in `nk_customers`, keyed by the same
 * id the derivation produces.
 *
 * Everything else about a customer (totals, visit count, usual vehicle,
 * usual size) is computed from jobs, so it can never fall out of sync
 * with what was actually logged.
 */
export interface CustomerOverride {
  id: string;
  /** Overrides the name taken from the most recent job. */
  name?: string;
  companyName?: string;
  email?: string;
  addressLine?: string;
  /** Free-text operator note. */
  note?: string;
  tags?: string[];
  /** Access details worth having before arriving. */
  gateCode?: string;
  apartmentNumber?: string;
  wheelLockKeyLocation?: string;
  tpmsNotes?: string;
  preferredPaymentMethod?: string;
  vehicleMakeModel?: string;
  updatedAt?: number;
}

/** A customer, assembled from their jobs plus any stored overrides. */
export interface Customer {
  /** `p_<11-digit phone>` when a valid phone exists, else `n_<name slug>`. */
  id: string;
  name: string;
  phone: string;
  /** Formatted for display, e.g. "(954) 270-5974". */
  phoneDisplay: string;
  companyName?: string;
  email?: string;
  addressLine?: string;
  note?: string;
  tags: string[];
  gateCode?: string;
  apartmentNumber?: string;
  wheelLockKeyLocation?: string;
  tpmsNotes?: string;
  preferredPaymentMethod?: string;

  /** Completed work only — excludes bookings and cancellations. */
  jobCount: number;
  /** Bookings not yet worked. */
  scheduledCount: number;
  lifetimeRevenue: number;
  lifetimeProfit: number;
  /** ISO dates, YYYY-MM-DD. Empty when they have never been serviced. */
  firstJobAt: string;
  lastJobAt: string;
  /** Days since the last job; Infinity when there are none. */
  daysSinceLastJob: number;
  /** Averaged gap between visits, or null with fewer than two jobs. */
  avgDaysBetweenJobs: number | null;

  usualCity: string | null;
  usualService: string | null;
  usualTireSize: string | null;
  usualVehicleType: string | null;
  vehicleMakeModel?: string;

  vipTier: 'Standard' | 'Gold' | 'Platinum';
  status: 'Active' | 'Inactive';
  /** This customer's jobs, newest first. */
  jobs: Job[];
}

export type ToastKind = 'ok' | 'err' | 'info';
export type Toast = (msg: string, kind?: ToastKind) => void;

export type TabId =
  | 'dashboard' | 'add' | 'history' | 'inventory' | 'customers' | 'customerProfile'
  | 'insights' | 'expenses' | 'payouts' | 'settings';

export type SyncStatus = 'local' | 'syncing' | 'connected';
