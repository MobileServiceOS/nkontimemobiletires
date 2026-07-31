// src/lib/inventoryBulk.ts
// ═══════════════════════════════════════════════════════════════════
//  Bulk stock import — parsing pasted text, and merging it into stock.
//
//  Parsing is separated from merging so the Bulk Upload modal can show a
//  row-by-row preview (valid / invalid, with a reason) before anything is
//  written. An import that silently drops three malformed lines is worse
//  than one that refuses them out loud.
//
//  Two input formats are accepted because operators produce both: proper
//  CSV exported from a spreadsheet, and the shorthand they actually type
//  while counting the van — "185/55/15 used 1 truck".
//
//  Dedupe key is size + brand + condition + location. Two rows matching on
//  all four are the same pile of tires, so quantities add rather than
//  creating a duplicate row.
// ═══════════════════════════════════════════════════════════════════

import { uid } from '@/lib/format';
import { sanitizeInvItem } from '@/lib/sanitize';
import { normalizeTireSize } from '@/lib/tireSize';
import type { InventoryItem } from '@/types';

export interface ParsedRow {
  ok: boolean;
  errorMsg: string;
  item: Partial<InventoryItem>;
  raw: string;
  rowNum: number;
}

export interface ParseResult {
  rows: ParsedRow[];
  errors: string[];
}

export function invDedupeKey(item: Partial<InventoryItem>): string {
  return [
    normalizeTireSize(item.size || '') || (item.size || '').toLowerCase().trim(),
    String(item.brand || '').toLowerCase().trim(),
    String(item.condition || 'New').toLowerCase().trim(),
    String(item.location || '').toLowerCase().trim(),
  ].join('|');
}

/** Collapse an existing list on size + condition alone. Used for cleanup
 *  passes, not for imports — imports use the finer invDedupeKey. */
export function dedupeInventory(items: InventoryItem[]): InventoryItem[] {
  const seen: Record<string, InventoryItem> = {};
  (items || [])
    .filter((i) => (i.size || '').trim())
    .forEach((i) => {
      const cond = String(i.condition || '').toLowerCase() === 'used' ? 'used' : 'new';
      const key = `${i.size.toLowerCase().replace(/\s+/g, '')}|${cond}`;
      if (!seen[key]) {
        seen[key] = { ...i, qty: Number(i.qty || 0) };
      } else {
        seen[key].qty += Number(i.qty || 0);
        if (!seen[key].cost && i.cost) seen[key].cost = i.cost;
      }
    });
  return Object.values(seen);
}

/** Split one CSV line, honoring double-quoted cells that contain commas. */
function splitCsvLine(raw: string): string[] {
  const cells: string[] = [];
  let buf = '';
  let inQ = false;
  for (let c = 0; c < raw.length; c++) {
    const ch = raw[c];
    if (ch === '"') { inQ = !inQ; continue; }
    if (ch === ',' && !inQ) { cells.push(buf.trim()); buf = ''; continue; }
    buf += ch;
  }
  cells.push(buf.trim());
  return cells;
}

/**
 * Reinterpret a comma-less line as the shorthand format:
 *   "<size> [new|used] [qty] [truck]"
 * Returns CSV-shaped cells, or null if it does not start with a tire size.
 * Condition defaults to Used — the shorthand is used almost exclusively
 * when counting take-offs, and a wrong "New" overstates stock value.
 */
function parseLooseLine(loose: string): string[] | null {
  const sizeMatch = loose.replace(/\\/g, '/').match(/^(\d{3}\/\d{2,3}\/\d{2,3}|\d{3}\/\d{2,3}R\d{2,3})\b/i);
  if (!sizeMatch) return null;
  const size = sizeMatch[1].replace(/^(\d{3})\/(\d{2,3})\/(\d{2,3})$/, '$1/$2R$3');
  const rest = loose.slice(sizeMatch[0].length).trim();
  const condMatch = rest.match(/\b(new|used|use)\b/i);
  const condStr = condMatch ? (condMatch[1].toLowerCase() === 'new' ? 'New' : 'Used') : 'Used';
  const qtyMatch = rest.match(/\b(\d+)\b/);
  const qtyStr = qtyMatch ? qtyMatch[1] : '';
  const locStr = /\b(in\s+)?truck\b/i.test(rest) ? 'Truck' : '';
  return [size, '', condStr, qtyStr, '', '', locStr, ''];
}

/**
 * Parse pasted stock text.
 *
 * Columns: tireSize, brand, condition, quantity, cost, sellingPrice,
 * location, notes. Blank lines and `#` comments are skipped, and a header
 * row is detected and dropped.
 */
export function parseBulkInventoryCSV(text: string): ParseResult {
  const rows: ParsedRow[] = [];
  const errors: string[] = [];
  if (!text || typeof text !== 'string') return { rows, errors: ['Empty input.'] };

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  if (lines.length === 0) return { rows, errors: ['No rows found.'] };

  const first = lines[0].toLowerCase();
  const startIdx =
    first.includes('tiresize') || first.startsWith('size,') || first.startsWith('tire size') ? 1 : 0;

  for (let i = startIdx; i < lines.length; i++) {
    const raw = lines[i];
    let cells = splitCsvLine(raw);

    // No commas at all → try the shorthand format before rejecting the line.
    if (cells.length === 1 && cells[0].length > 0) {
      const loose = parseLooseLine(cells[0]);
      if (loose) cells = loose;
    }

    const [tireSize = '', brand = '', condition = '', quantity = '', cost = '', sellingPrice = '', location = '', notes = ''] = cells;
    const rowNum = i + 1;
    const problems: string[] = [];

    if (!tireSize) problems.push('missing tire size');
    const qtyN = Number(quantity);
    // qty 0 is legitimate — it records a size that is currently out of stock.
    if (quantity === '' || !Number.isFinite(qtyN) || qtyN < 0) problems.push('missing/invalid quantity');
    const costN = Number(cost);
    if (cost && (!Number.isFinite(costN) || costN < 0)) problems.push('invalid cost');
    const sellN = Number(sellingPrice);
    if (sellingPrice && (!Number.isFinite(sellN) || sellN < 0)) problems.push('invalid selling price');

    const item: Partial<InventoryItem> = {
      size: tireSize,
      brand,
      condition: /used/i.test(condition) ? 'Used' : 'New',
      qty: Number.isFinite(qtyN) && qtyN >= 0 ? Math.floor(qtyN) : 0,
      cost: Number.isFinite(costN) ? costN : 0,
      sellPrice: Number.isFinite(sellN) ? sellN : 0,
      location,
      notes,
    };

    rows.push({ ok: problems.length === 0, errorMsg: problems.join(', '), item, raw, rowNum });
    if (problems.length) errors.push(`Row ${rowNum}: ${problems.join(', ')}`);
  }
  return { rows, errors };
}

export interface MergeResult {
  nextInventory: InventoryItem[];
  added: number;
  merged: number;
}

/**
 * Fold parsed rows into existing stock. Matching rows gain quantity;
 * cost / sell price / notes / location are only overwritten when the
 * incoming row actually supplies a value, so a shorthand paste that omits
 * cost cannot wipe pricing that was already recorded.
 */
export function mergeBulkInventory(
  existing: InventoryItem[] | null | undefined,
  parsedRows: Pick<ParsedRow, 'ok' | 'item'>[],
): MergeResult {
  const arr = Array.isArray(existing) ? existing.slice() : [];
  const keyIdx = new Map<string, number>();
  arr.forEach((it, idx) => keyIdx.set(invDedupeKey(it), idx));

  let added = 0;
  let merged = 0;
  for (const r of parsedRows) {
    if (!r.ok) continue;
    const k = invDedupeKey(r.item);
    const idx = keyIdx.get(k);
    if (idx !== undefined) {
      const cur = arr[idx];
      arr[idx] = {
        ...cur,
        qty: Number(cur.qty || 0) + Number(r.item.qty || 0),
        cost: (r.item.cost || 0) > 0 ? Number(r.item.cost) : Number(cur.cost || 0),
        sellPrice: (r.item.sellPrice || 0) > 0 ? Number(r.item.sellPrice) : Number(cur.sellPrice || 0),
        notes: r.item.notes || cur.notes || '',
        location: r.item.location || cur.location || '',
      };
      merged++;
    } else {
      arr.push(sanitizeInvItem({ id: uid(), ...r.item }));
      keyIdx.set(k, arr.length - 1);
      added++;
    }
  }
  return { nextInventory: arr, added, merged };
}
