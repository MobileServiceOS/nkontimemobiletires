// src/lib/inventoryNotesParser.ts
// ═══════════════════════════════════════════════════════════════════
//  Free-text stock parser, ported from Mobile Service OS.
//
//  The CSV import in inventoryBulk expects columns, or a narrow
//  "<size> <condition> <qty>" shorthand. This handles the third thing
//  operators actually produce: a note typed into Notes or texted to
//  themselves while counting the van.
//
//  Handles:
//    225/65R17 5
//    225/65R17 x5 $80
//    245/40R18 used 2 @$95
//    225-65R17 USED qty 2
//    275/35R20 Michelin 1 new $120
//    5x 225/65R17 used
//
//  Flags (rather than silently dropping):
//    "bring more tires"  → no size pattern → "No tire size found"
//
//  Output is shaped to match the CSV path's ParsedRow so the same
//  preview grid and dedupe-on-import flow handles both.
// ═══════════════════════════════════════════════════════════════════

import type { ParsedRow } from '@/lib/inventoryBulk';

/**
 * Pull a canonical size out of a line of free text. Accepts digits
 * separated by /, -, R, or spaces — "225/65R17", "225 65 17",
 * "225/65/17", "225-65-17" — and always emits "225/65R17".
 */
export function extractTireSize(s: string): string {
  const m = s.match(/(\d{3})\s*[/\- ]\s*(\d{2})\s*[R\-/ ]\s*(\d{2})\b/i);
  if (!m) return '';
  return `${m[1]}/${m[2]}R${m[3]}`;
}

/**
 * Canonicalize a typed search query when it parses as a size, so
 * "215/55/17" and "215-55-17" both find stock stored as "215/55R17".
 * Anything that is not a full width/aspect/rim triple — a partial like
 * "215", or a brand name — passes through untouched.
 */
export function normalizeTireSizeQuery(q: string): string {
  if (!q) return '';
  return extractTireSize(q) || q;
}

/** Cost from a $- or @-prefixed number: "$80", "@ 95.50", "@$120". */
export function extractCost(s: string): number {
  const m = s.match(/[$@]\s*\$?\s*(\d{1,4}(?:\.\d{1,2})?)/);
  return m ? Number(m[1]) || 0 : 0;
}

/** "used" / "blem" / "blemished" → Used. Everything else → New. */
export function extractCondition(s: string): 'New' | 'Used' {
  if (/\bused\b/i.test(s)) return 'Used';
  if (/\bblem(?:ished)?\b/i.test(s)) return 'Used';
  return 'New';
}

/**
 * Quantity, read AFTER stripping the size, cost, and condition words —
 * otherwise the three numbers in a tire size win every scan.
 * Recognizes "x5", "5x", "qty 5", "5 pcs", "5 ea", then falls back to
 * the first standalone 1–3 digit number left over.
 */
export function extractQuantity(line: string): number {
  const residue = line
    .replace(/(\d{3})\s*[/\- ]\s*(\d{2})\s*[R\-/ ]\s*(\d{2})\b/i, ' ')
    .replace(/[$@]\s*\$?\s*\d{1,4}(?:\.\d{1,2})?/g, ' ')
    .replace(/\bnew\b|\bused\b|\bblem(?:ished)?\b/gi, ' ')
    .replace(/[,;:]/g, ' ')
    .trim();

  const m = residue.match(
    /x\s*(\d{1,3})\b|(\d{1,3})\s*x\b|qty\s*[:\s]*(\d{1,3})|(\d{1,3})\s*(?:pcs?|ea|each)\b/i,
  );
  if (m) {
    const n = Number(m[1] || m[2] || m[3] || m[4]);
    if (n > 0 && n < 1000) return n;
  }

  const fallback = residue.match(/\b(\d{1,3})\b/);
  if (fallback) {
    const n = Number(fallback[1]);
    if (n > 0 && n < 1000) return n;
  }
  return 0;
}

/**
 * Parse a block of free text, one stock entry per line.
 *
 * Blank lines, rules of dashes, and bare headers ("Inventory:") are
 * skipped. A line with no recognizable size comes back flagged rather
 * than dropped, so the preview shows the operator what it could not read.
 *
 * A line with a size but no quantity defaults to 1 rather than erroring:
 * a pasted list of bare sizes means "one of each", and rejecting 70 lines
 * to make someone retype "1" seventy times is not a useful import.
 */
export function parseInventoryNotes(text: string): ParsedRow[] {
  const lines = text.split(/\r?\n/);
  const rows: ParsedRow[] = [];
  let rowNum = 0;

  for (const line of lines) {
    const raw = line.trim();
    if (!raw) continue;
    if (/^[-=*_]{3,}$/.test(raw)) continue;
    if (/^(inventory|tires?|stock|list)\s*[:\-]?\s*$/i.test(raw)) continue;
    rowNum++;

    const size = extractTireSize(raw);
    if (!size) {
      rows.push({
        ok: false,
        errorMsg: 'No tire size found',
        item: { size: '', condition: 'New', qty: 0, cost: 0, sellPrice: 0, location: '', notes: raw },
        raw,
        rowNum,
      });
      continue;
    }

    const parsedQty = extractQuantity(raw);
    rows.push({
      ok: true,
      errorMsg: '',
      item: {
        size,
        brand: '',
        condition: extractCondition(raw),
        qty: parsedQty > 0 ? parsedQty : 1,
        cost: extractCost(raw),
        sellPrice: 0,
        location: '',
        notes: '',
      },
      raw,
      rowNum,
    });
  }
  return rows;
}
