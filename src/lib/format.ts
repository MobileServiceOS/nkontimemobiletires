// src/lib/format.ts
// ═══════════════════════════════════════════════════════════════════
//  Small formatting and math primitives shared across the app.
//
//  Every date here is pinned to America/New_York rather than the device
//  clock: the operator can be on the road with a phone that has picked up
//  another timezone, and a job logged at 11pm must still land on the same
//  business day the week/goal math uses.
// ═══════════════════════════════════════════════════════════════════

const TZ = 'America/New_York';

/** Today's business date as YYYY-MM-DD. */
export const TODAY = (): string => new Date().toLocaleDateString('en-CA', { timeZone: TZ });

/** Current business time as 24h HH:MM. Intl renders midnight as "24" in
 *  some engines, so it is folded back to "00". */
export const NOW_HHMM = (): string => {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ, hour12: false, hour: '2-digit', minute: '2-digit',
  });
  return f.format(new Date()).replace(/^24/, '00');
};

/** "14:05" → "2:05 PM". Returns "" for anything unparseable. */
export const fmtTime = (hhmm: string): string => {
  if (!hhmm || typeof hhmm !== 'string') return '';
  const m = hhmm.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '';
  let h = Number(m[1]);
  const mins = m[2];
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  if (h === 0) h = 12;
  return `${h}:${mins} ${ap}`;
};

/** Short haptic tap. Silently no-ops where the API is unavailable (iOS Safari). */
export const haptic = (ms = 10): void => {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch {
    /* unsupported — nothing to do */
  }
};

/** A short, collision-resistant id for locally created records. */
export const uid = (): string =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

/** Round to cents. The EPSILON nudge keeps 1.005 from landing on 1.00. */
export const r2 = (n: unknown): number =>
  Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;

export const money = (n: unknown): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(n || 0));

export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
