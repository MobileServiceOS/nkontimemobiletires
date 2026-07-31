// src/lib/phone.ts
// ═══════════════════════════════════════════════════════════════════
//  Canonical US phone normalization. Ported from Mobile Service OS.
//
//  Single source of truth for the customer key. The same person gets
//  typed in as "954-270-5974", "(954) 270-5974", "9542705974" and
//  "+19542705974" across a year of jobs — without one canonical form,
//  they become four customers and every lifetime total is wrong.
//
//  US / NANP only. Anything else comes back { valid: false } with blank
//  e164/digits, and callers must gate on `valid` before using it as a
//  key. The raw string is echoed via `formatted` so the UI keeps showing
//  what the operator typed.
// ═══════════════════════════════════════════════════════════════════

export interface NormalizedPhone {
  /** '+19542705974', or '' when invalid. */
  e164: string;
  /** '19542705974', or '' when invalid. The customer key. */
  digits: string;
  /** '(954) 270-5974' for display; the raw input passes through when invalid. */
  formatted: string;
  valid: boolean;
}

export function normalizePhone(raw: string): NormalizedPhone {
  if (typeof raw !== 'string') {
    return { e164: '', digits: '', formatted: '', valid: false };
  }
  const trimmed = raw.trim();
  const stripped = trimmed.replace(/[^\d+]/g, '');
  let digits = stripped.startsWith('+') ? stripped.slice(1) : stripped;
  // A bare 10-digit number is US — add the country code so it keys the
  // same as the 11-digit spelling of the same number.
  if (digits.length === 10) digits = `1${digits}`;
  const valid = digits.length === 11 && digits[0] === '1';
  if (!valid) return { e164: '', digits: '', formatted: trimmed, valid: false };
  return {
    e164: `+${digits}`,
    digits,
    formatted: `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7, 11)}`,
    valid: true,
  };
}

export const isValidPhone = (raw: string): boolean => normalizePhone(raw).valid;

/** Display helper. Invalid input passes through unchanged so older job
 *  records with odd phone strings still render readably. */
export function formatPhoneForDisplay(phone: string): string {
  if (!phone) return '';
  const n = normalizePhone(phone);
  return n.valid ? n.formatted : phone;
}

/** `tel:` href, falling back to the raw digits for non-NANP input. */
export function telHref(phone: string): string {
  const n = normalizePhone(phone);
  return `tel:${n.valid ? n.e164 : String(phone || '').replace(/[^\d+]/g, '')}`;
}
