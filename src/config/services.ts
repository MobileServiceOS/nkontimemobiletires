// src/config/services.ts
// ═══════════════════════════════════════════════════════════════════
//  The service catalog and the fixed option lists that drive the job
//  form's chips and dropdowns.
//
//  SERVICE_KEYS is the source of truth: it sets the order services appear
//  in, and every per-service pricing rule in Settings is keyed by these
//  exact strings. Renaming one orphans its saved pricing rule (the app
//  falls back to defaults), so treat these as stable identifiers rather
//  than display copy.
// ═══════════════════════════════════════════════════════════════════

export const SERVICE_KEYS = [
  'Flat Tire Repair',
  'Plug & Patch Repair',
  'Tire Replacement',
  'Tire Installation',
  'Mobile Mount & Balance',
  'Tire Rotation',
  'Mobile Tire Service',
  'Roadside Assistance',
  'Spare Tire Change',
  'Jump Start',
  'Fuel Delivery',
  'Lockout Service',
  'Tractor-Trailer Service',
  'Commercial / Fleet Service',
  'Semi-Truck Tire Service',
  'RV Tire Service',
  'Other',
];

export const SERVICE_OPTIONS = SERVICE_KEYS.slice();

export const VEHICLE_TYPES = ['Car', 'SUV / Truck', 'Semi-Truck', 'Tractor-Trailer', 'RV / Motorhome'];

export const PAYMENT_OPTIONS = [
  { label: 'Cash', icon: '💵' },
  { label: 'Zelle', icon: '🟣' },
  { label: 'Card', icon: '💳' },
  { label: 'Cash App', icon: '🟢' },
  { label: 'Venmo', icon: '💙' },
  { label: 'Check', icon: '✍️' },
];

export const SOURCE_QUICK = [
  { label: 'Google', icon: '🔍' },
  { label: 'Google Maps', icon: '🗺' },
  { label: 'TikTok', icon: '🎵' },
  { label: 'ChatGPT', icon: '🤖' },
  { label: 'Referral', icon: '🤝' },
  { label: 'Returning Customer', icon: '🔁' },
  { label: 'Other', icon: '⋯' },
];

/** 'Scheduled' is a booking — work not yet done. It is the one status
 *  excluded from every revenue total (see lib/jobStatus). */
export const STATUS_OPTIONS = [
  'Scheduled', 'Paid', 'Pending Payment', 'Unpaid', 'Completed', 'Cancelled',
];

/** Compact labels for the tight chip rows on the dashboard. */
const SERVICE_SHORTNAMES: Record<string, string> = {
  'Mobile Tire Service': 'Mobile',
  'Flat Tire Repair': 'Repair',
  'Plug & Patch Repair': 'Plug',
  'Tire Replacement': 'Replace',
  'Tire Installation': 'Install',
  'Mobile Mount & Balance': 'M&B',
  'Tire Rotation': 'Rotation',
  'Roadside Assistance': 'Roadside',
  'Commercial / Fleet Service': 'Fleet',
  'Semi-Truck Tire Service': 'Semi',
  'RV Tire Service': 'RV',
  'Spare Tire Change': 'Spare',
  'Jump Start': 'Jump',
};

export const shortService = (name: string): string => SERVICE_SHORTNAMES[name] || name;

/** Job condition flags: [key, chip label, profit premium in dollars]. The
 *  dollar amounts are applied by premiums() in lib/pricing. */
export const FLAGS: [keyof FlagFields, string, number][] = [
  ['emergency', '🚨 Emergency', 20],
  ['lateNight', '🌙 Late Night', 20],
  ['highway', '🛣 Highway', 15],
  ['weekend', '📅 Weekend', 10],
];

export interface FlagFields {
  emergency: boolean;
  lateNight: boolean;
  highway: boolean;
  weekend: boolean;
}

/** Natural-language service names for the review-request SMS. */
export const SVC_PHRASES: Record<string, string> = {
  'Flat Tire Repair': 'flat tire repair',
  'Plug & Patch Repair': 'plug and patch tire repair',
  'Tire Replacement': 'tire replacement',
  'Tire Installation': 'tire installation',
  'Mobile Mount & Balance': 'mobile mount and balance',
  'Tire Rotation': 'tire rotation',
  'Mobile Tire Service': 'mobile tire service',
  'Roadside Assistance': 'roadside assistance',
  'Commercial / Fleet Service': 'fleet tire service',
  'Semi-Truck Tire Service': 'semi-truck tire service',
  'RV Tire Service': 'RV tire service',
  'Spare Tire Change': 'spare tire change',
  'Jump Start': 'jump start service',
};

export const DEFAULT_TIRE_SIZES = [
  '245/40R18', '225/65R17', '225/60R18', '215/55R16', '255/50R17', '225/55R18',
  '235/40R19', '245/50R20', '275/35R21', '275/40R22', '275/50R22', '195/60R16',
];
