// src/lib/exportData.ts
// ═══════════════════════════════════════════════════════════════════
//  Pure CSV builders for the self-serve data export.
//
//  Ported from Mobile Service OS's exportCsv.ts and re-pointed at N&K's
//  own schema. No DOM, no Firestore, no platform APIs — just data → CSV
//  text — so the column contract is verifiable in isolation. Delivery
//  lives in lib/download.
//
//  The export reads RAW documents, which is why two things are handled
//  here rather than assumed:
//
//  1. Nested fields (inventoryDeductions, inventoryUsed) are stored as
//     JSON STRINGS by fbSet. A raw doc would dump those strings into a
//     cell; they are dropped from the CSV entirely and kept in the JSON
//     export, which is the format that can actually represent them.
//  2. directCost and grossProfit are computed here, so the spreadsheet
//     carries margin without the operator rebuilding the mileage formula.
// ═══════════════════════════════════════════════════════════════════

import { jobDirectCost, jobGrossProfit } from '@/lib/pricing';
import type { Settings } from '@/types';

export type ExportRow = Record<string, unknown>;

/** Jobs export columns, in output order — a full per-job record: identity,
 *  location, vehicle, tire detail, every cost plus computed directCost /
 *  grossProfit, payment, and the premium flags. Scalars only. */
export const JOBS_CSV_COLUMNS = [
  'id', 'date', 'startTime',
  'customerName', 'customerPhone',
  'area', 'service', 'vehicleType', 'status', 'source',
  'tireSize', 'qty', 'tireSource', 'tireBrand', 'tireModel', 'tireVendor',
  'revenue', 'tireCost', 'miscCost', 'miles', 'directCost', 'grossProfit',
  'payment',
  'emergency', 'lateNight', 'highway', 'weekend',
  'inventoryDeducted', 'inventoryShortfall',
  'note',
] as const;

export const INVENTORY_CSV_COLUMNS = [
  'id', 'size', 'brand', 'model', 'condition', 'qty', 'cost', 'sellPrice',
  'location', 'treadDepth', 'dotCode', 'notes', 'createdAt',
] as const;

export const EXPENSES_CSV_COLUMNS = ['id', 'date', 'name', 'amount'] as const;

/**
 * One CSV cell. Null / undefined → empty; Firestore Timestamps (anything
 * exposing toDate()) → ISO, so date columns read as dates instead of
 * "[object Object]"; booleans → true/false; anything containing a comma,
 * quote or newline is quoted with doubled inner quotes (RFC-4180).
 */
function csvCell(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'object' && typeof (v as { toDate?: unknown }).toDate === 'function') {
    return (v as { toDate: () => Date }).toDate().toISOString();
  }
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows × ordered columns → CSV text (header + one line per row). */
export function toCsv(rows: ExportRow[], columns: readonly string[]): string {
  const head = columns.join(',');
  const body = rows.map((r) => columns.map((c) => csvCell(r[c])).join(',')).join('\n');
  return `${head}\n${body}`;
}

/**
 * Build the jobs CSV. `settings` supplies costPerMile so the travel share
 * of directCost matches what the app displays; omitting it falls back to
 * the same $0.65 default the app uses, so margin still computes.
 */
export function buildJobsCsv(jobs: ExportRow[], settings?: Partial<Settings>): string {
  const s = (settings || {}) as Partial<Settings>;
  const rows = jobs.map((j) => ({
    ...j,
    directCost: jobDirectCost(j, s),
    grossProfit: jobGrossProfit(j, s),
  }));
  return toCsv(rows, JOBS_CSV_COLUMNS);
}

export function buildInventoryCsv(inventory: ExportRow[]): string {
  return toCsv(inventory, INVENTORY_CSV_COLUMNS);
}

export function buildExpensesCsv(expenses: ExportRow[]): string {
  return toCsv(expenses, EXPENSES_CSV_COLUMNS);
}

/** YYYY-MM-DD stamp for export filenames, in local time. */
export function stamp(): string {
  return new Date().toLocaleDateString('en-CA');
}

/** Firestore Timestamps → ISO strings so the JSON backup is readable. */
export function jsonReplacer(_key: string, value: unknown): unknown {
  if (value && typeof value === 'object' && typeof (value as { toDate?: unknown }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return value;
}
