// src/lib/inventoryReservations.ts
// ═══════════════════════════════════════════════════════════════════
//  Holding stock for upcoming work. Ported from Mobile Service OS.
//
//  A row can carry reservations that earmark part of its qty. Available
//  quantity is DERIVED — qty minus the reserved sum — rather than stored,
//  so the two can never drift apart. The tire stays counted in stock
//  (it is physically on the van) but cannot be promised twice.
//
//  All helpers are pure and never mutate their input.
// ═══════════════════════════════════════════════════════════════════

import { uid } from '@/lib/format';
import type { InventoryItem, ReservedSlot } from '@/types';

export function reservedQty(item: InventoryItem): number {
  if (!Array.isArray(item.reservations)) return 0;
  let sum = 0;
  for (const slot of item.reservations) {
    const q = Number(slot?.qty);
    if (Number.isFinite(q) && q > 0) sum += q;
  }
  return sum;
}

export function availableQty(item: InventoryItem): number {
  return Math.max(0, Number(item.qty || 0) - reservedQty(item));
}

/** Reserve `qty`. Refuses to over-reserve — a hold that exceeds what is
 *  actually free is how two customers get promised the same tire. */
export function addReservation(
  item: InventoryItem,
  qty: number,
  label?: string,
  now?: string,
): InventoryItem {
  if (!Number.isFinite(qty) || qty <= 0) return item;
  if (qty > availableQty(item)) return item;
  const slot: ReservedSlot = {
    id: uid(),
    qty,
    createdAt: now || new Date().toISOString(),
  };
  if (label && label.trim()) slot.label = label.trim();
  return { ...item, reservations: [...(item.reservations || []), slot] };
}

export function removeReservation(item: InventoryItem, reservationId: string): InventoryItem {
  if (!Array.isArray(item.reservations)) return { ...item };
  const reservations = item.reservations.filter((r) => r.id !== reservationId);
  if (reservations.length === item.reservations.length) return { ...item };
  // Drop the field when empty so "nothing reserved" is consistently undefined.
  return reservations.length ? { ...item, reservations } : { ...item, reservations: undefined };
}
