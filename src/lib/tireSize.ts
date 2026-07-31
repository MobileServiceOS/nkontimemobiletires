// src/lib/tireSize.ts
// ═══════════════════════════════════════════════════════════════════
//  Tire size normalization.
//
//  Operators type sizes half a dozen ways — "225/65R17", "225 65 17",
//  "225/65/17", "225-65-r17". Matching stock to a job requires one
//  canonical form, so everything collapses to WWW/AARDD ("225/65R17").
//  Returns "" when the input is not a recognizable size, and callers
//  treat that as "no match possible" rather than falling back to a
//  loose string compare.
// ═══════════════════════════════════════════════════════════════════

export function normalizeTireSize(s: unknown): string {
  if (!s) return '';
  const m = String(s).match(/(\d{3})\s*[/\-\s]+\s*(\d{2,3})\s*[/\-\s]*\s*R?\s*(\d{2})/i);
  if (!m) return '';
  return `${m[1]}/${m[2]}R${m[3]}`;
}

/** Rim diameter tag ("R17") used to group and filter the stock list. */
export const rimOf = (s: unknown): string => {
  const m = String(s || '').match(/R(\d{2,3})$/i);
  return m ? `R${m[1]}` : '';
};
