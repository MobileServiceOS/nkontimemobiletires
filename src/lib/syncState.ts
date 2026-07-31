// src/lib/syncState.ts
// ═══════════════════════════════════════════════════════════════════
//  Tracks when the Firestore listeners have finished reporting.
//
//  Extracted from App.tsx after a bug that only showed up against real
//  rules: readiness counted SUCCESSES, so a collection the rules denied
//  never reported, the counter never completed, and the header badge sat
//  on "Sync" forever even though every other collection was live.
//
//  The rule that prevents it: a source that FAILED is settled, not
//  pending. Denied is an answer.
//
//  Kept as a tiny state machine rather than a counter so the caller can
//  say WHICH collection was refused — the difference between a useful
//  warning and a mystery.
// ═══════════════════════════════════════════════════════════════════

export interface SyncTracker {
  /** Record an outcome for one source. Repeat reports are ignored, so a
   *  listener that fires many times cannot complete the set on its own. */
  settle: (name: string, err?: unknown) => void;
  /** True once every source has reported, either way. */
  isSettled: () => boolean;
  /** Sources that reported an error, in the order they failed. */
  failures: () => string[];
}

/**
 * @param sources every listener that will report
 * @param onSettled called ONCE, when the last source reports; receives
 *        the names of any that failed
 */
export function createSyncTracker(
  sources: readonly string[],
  onSettled: (failures: string[]) => void,
): SyncTracker {
  const settled = new Set<string>();
  const failed: string[] = [];
  let done = false;

  return {
    settle(name, err) {
      // Unknown names would let a typo complete the set early.
      if (!sources.includes(name)) return;
      if (err && !failed.includes(name)) failed.push(name);
      settled.add(name);
      if (done || settled.size < sources.length) return;
      done = true;
      onSettled([...failed]);
    },
    isSettled: () => settled.size >= sources.length,
    failures: () => [...failed],
  };
}
