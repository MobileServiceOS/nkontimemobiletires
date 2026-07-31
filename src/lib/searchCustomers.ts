// src/lib/searchCustomers.ts
// ═══════════════════════════════════════════════════════════════════
//  Customer search, ranked. Adapted from Mobile Service OS.
//
//  MSOS runs prefix queries against Firestore over tens of thousands of
//  customers. N&K's directory fits in memory, so this filters and ranks
//  locally — which also means it works with no signal.
//
//  Digits in the query are matched against the phone with punctuation
//  stripped, so "2705974" finds "(954) 270-5974". Everything else is a
//  case-insensitive substring match across name, company, city, usual
//  tire size, and notes.
//
//  Ranking puts a name prefix first, because typing "da" and getting
//  "Dana Reid" third — behind two people whose NOTES mention "update" —
//  is what makes search feel broken.
// ═══════════════════════════════════════════════════════════════════

import { normalizeTireSizeQuery } from '@/lib/inventoryNotesParser';
import type { Customer } from '@/types';

const digitsOf = (s: string): string => String(s || '').replace(/\D/g, '');

export function searchCustomers(customers: readonly Customer[], rawQuery: string): Customer[] {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return customers.slice();

  const qDigits = digitsOf(q);
  // "215/55/17" and "215-55-17" should both find stock recorded as
  // "215/55R17", so canonicalize a size-shaped query.
  const qSize = normalizeTireSizeQuery(q).toLowerCase();

  const scored: { c: Customer; score: number }[] = [];

  for (const c of customers) {
    const name = c.name.toLowerCase();
    const company = (c.companyName || '').toLowerCase();
    const city = (c.usualCity || '').toLowerCase();
    const size = (c.usualTireSize || '').toLowerCase();
    const note = (c.note || '').toLowerCase();
    const tags = c.tags.join(' ').toLowerCase();
    const phoneDigits = digitsOf(c.phone);

    let score = 0;
    if (name.startsWith(q)) score = 100;
    else if (name.includes(q)) score = 80;
    else if (company.startsWith(q)) score = 70;
    else if (company.includes(q)) score = 60;
    // A 3+ digit run is a phone search; shorter is too noisy to trust.
    else if (qDigits.length >= 3 && phoneDigits.includes(qDigits)) score = 90;
    else if (size && (size.includes(qSize) || size.includes(q))) score = 40;
    else if (city.includes(q)) score = 30;
    else if (note.includes(q) || tags.includes(q)) score = 20;

    if (score > 0) scored.push({ c, score });
  }

  // Equal relevance falls back to most recent — the more useful default
  // when several customers match a common first name.
  return scored
    .sort((a, b) => b.score - a.score || b.c.lastJobAt.localeCompare(a.c.lastJobAt))
    .map((s) => s.c);
}
