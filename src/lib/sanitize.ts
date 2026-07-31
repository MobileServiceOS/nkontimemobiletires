// src/lib/sanitize.ts
// ═══════════════════════════════════════════════════════════════════
//  Coercion at the boundary.
//
//  Anything arriving from localStorage, Firestore, a CSV paste, or a
//  half-filled form goes through here before the app treats it as a Job
//  or an InventoryItem. That means the rest of the codebase can assume
//  `revenue` is a number and `condition` is exactly "New" or "Used" —
//  no defensive Number() calls scattered through the render path.
//
//  Every field gets a default; nothing returns undefined. Firestore
//  rejects undefined on write, and a missing numeric silently poisons
//  every total it feeds.
// ═══════════════════════════════════════════════════════════════════

import { TODAY, uid } from '@/lib/format';
import type { InventoryDeduction, InventoryItem, Job, ReservedSlot, TireSource } from '@/types';

const TIRE_SOURCES: TireSource[] = ['Inventory', 'Bought for this job', 'Customer supplied'];

function parseMaybeJson(v: unknown): unknown {
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return null;
  }
}

export function sanitizeJob(input: unknown): Job {
  const j = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

  const src = String(j.tireSource || 'Inventory') as TireSource;
  const validSrc: TireSource = TIRE_SOURCES.includes(src) ? src : 'Inventory';

  let inventoryDeductions = parseMaybeJson(j.inventoryDeductions);
  if (!Array.isArray(inventoryDeductions)) inventoryDeductions = null;

  let inventoryUsed = parseMaybeJson(j.inventoryUsed);
  if (!inventoryUsed || typeof inventoryUsed !== 'object') inventoryUsed = null;

  return {
    id: String(j.id || uid()),
    date: String(j.date || TODAY()),
    startTime: String(j.startTime || ''),
    service: String(j.service || 'Flat Tire Repair'),
    vehicleType: String(j.vehicleType || 'Car'),
    area: String(j.area || 'Lauderhill'),
    payment: String(j.payment || 'Cash'),
    status: String(j.status || 'Completed'),
    source: String(j.source || ''),
    customerName: String(j.customerName || ''),
    customerPhone: String(j.customerPhone || ''),
    tireSize: String(j.tireSize || ''),
    qty: Number(j.qty || 1),
    revenue: Number(j.revenue || 0),
    tireCost: Number(j.tireCost || 0),
    miscCost: Number(j.miscCost || 0),
    miles: Number(j.miles || 0),
    note: String(j.note || ''),
    emergency: !!j.emergency,
    lateNight: !!j.lateNight,
    highway: !!j.highway,
    weekend: !!j.weekend,
    tireSource: validSrc,
    tireBrand: String(j.tireBrand || ''),
    tireModel: String(j.tireModel || ''),
    tireVendor: String(j.tireVendor || ''),
    saveToInventory: !!j.saveToInventory,
    inventoryItemId: String(j.inventoryItemId || ''),
    inventoryDeducted: !!j.inventoryDeducted,
    inventoryDeductions: inventoryDeductions as InventoryDeduction[] | null,
    inventoryShortfall: Number(j.inventoryShortfall || 0),
    inventoryUsed: inventoryUsed as Record<string, unknown> | null,
  };
}

export function sanitizeInvItem(input: unknown): InventoryItem {
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const rawCond = String(i.condition || '').toLowerCase();
  const condition = rawCond === 'used' ? 'Used' : 'New';

  // Reservations arrive as a JSON string from Firestore (fbSet flattens
  // nested values) and as a live array from local state.
  let reservations = parseMaybeJson(i.reservations);
  if (!Array.isArray(reservations)) reservations = null;
  const slots = (reservations as ReservedSlot[] | null)
    ?.filter((r) => r && Number(r.qty) > 0)
    .map((r) => ({
      id: String(r.id || uid()),
      qty: Number(r.qty),
      ...(r.label ? { label: String(r.label) } : {}),
      createdAt: String(r.createdAt || new Date().toISOString()),
    }));

  const rp = Number(i.reorderPoint);

  return {
    id: String(i.id || uid()),
    size: String(i.size || ''),
    brand: String(i.brand || ''),
    model: String(i.model || ''),
    condition,
    // Negative stock is not a state the UI can represent — clamp at zero.
    qty: Math.max(0, Number(i.qty || 0)),
    cost: Number(i.cost || 0),
    // `price` is the field name older builds used for sell price.
    sellPrice: Number(i.sellPrice || i.price || 0),
    notes: String(i.notes || ''),
    location: String(i.location || ''),
    treadDepth: String(i.treadDepth || ''),
    dotCode: String(i.dotCode || ''),
    createdAt: Number(i.createdAt || Date.now()),
    // Left undefined rather than defaulted, so an untouched row does not
    // start writing a reorderPoint field to every document.
    ...(Number.isFinite(rp) && rp >= 0 ? { reorderPoint: rp } : {}),
    ...(slots && slots.length ? { reservations: slots } : {}),
  };
}
