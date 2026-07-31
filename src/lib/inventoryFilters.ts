// src/lib/inventoryFilters.ts
// ═══════════════════════════════════════════════════════════════════
//  Smart-filter chips, ported from Mobile Service OS.
//
//  These work over the data that already exists — no new fields to fill
//  in. Each chip substring-matches the row's brand / model / notes, so
//  an operator who writes "run flat" in the notes gets the filter for
//  free.
//
//  "Low Profile" also parses the aspect ratio out of the size, because
//  that one is knowable from the size alone and nobody writes it down.
// ═══════════════════════════════════════════════════════════════════

import type { InventoryItem } from '@/types';

export type SmartChip =
  | 'Run Flat' | 'Truck' | 'Commercial' | 'Trailer' | 'Low Profile' | 'SUV' | 'Tesla';

export const SMART_CHIPS: SmartChip[] = [
  'Run Flat', 'Truck', 'Commercial', 'Trailer', 'Low Profile', 'SUV', 'Tesla',
];

const KEYWORD: Record<SmartChip, string> = {
  'Run Flat': 'run flat',
  Truck: 'truck',
  Commercial: 'commercial',
  Trailer: 'trailer',
  'Low Profile': 'low profile',
  SUV: 'suv',
  Tesla: 'tesla',
};

const haystack = (item: InventoryItem): string =>
  [item.brand || '', item.model || '', item.notes || ''].join(' ').toLowerCase();

/** Aspect ratio from a "225/65R17"-shaped size → 65. Null if unparseable. */
function aspectRatio(size: string | undefined): number | null {
  if (!size) return null;
  const m = size.match(/\d+\s*\/\s*(\d+)/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
}

export function matchesSmartChip(item: InventoryItem, chip: SmartChip): boolean {
  if (haystack(item).includes(KEYWORD[chip])) return true;
  if (chip === 'Low Profile') {
    const ar = aspectRatio(item.size);
    if (ar !== null && ar < 50) return true;
  }
  return false;
}
