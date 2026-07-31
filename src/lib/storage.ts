// src/lib/storage.ts
// ═══════════════════════════════════════════════════════════════════
//  localStorage access.
//
//  The app is local-first: every write lands here immediately and the
//  Firestore listeners are an overlay on top. That means a dead network
//  or a signed-out device still logs jobs. Both helpers swallow errors on
//  purpose — Safari private mode throws on setItem, and losing the cache
//  must never take the running app down with it.
// ═══════════════════════════════════════════════════════════════════

export const KEYS = {
  jobs: 'nk-jobs-v2',
  settings: 'nk-settings-v2',
  inventory: 'nk-inventory-v2',
  expenses: 'nk-expenses-v1',
  sizes: 'nk-recent-sizes-v1',
  cities: 'nk-recent-cities-v1',
  calls: 'nk-calls-v1',
  customers: 'nk-customers-v1',
} as const;

/** Marks the moment inventory/jobs were wiped locally, so the Firestore
 *  listener does not immediately re-hydrate what was just cleared. */
export const WIPE_KEY = 'nk_inv_wiped_at';

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function persist(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota exceeded or private mode — the in-memory state is still correct */
  }
}
