// src/lib/migrate.ts
// ═══════════════════════════════════════════════════════════════════
//  Pull jobs out of localStorage namespaces used by earlier builds.
//
//  The tracker was renamed and re-keyed several times before landing on
//  nk-jobs-v2. A device that still holds one of the old keys would
//  otherwise open to an empty history, so this sweeps them in by id and
//  writes the merged set back. Ids already present win — a job that was
//  edited under the current key is not overwritten by its stale copy.
//
//  Safe to run on every boot: no old keys means nothing happens.
// ═══════════════════════════════════════════════════════════════════

import { KEYS, load, persist } from '@/lib/storage';
import type { Job } from '@/types';

const OLD_KEYS = ['nk-jobs-v1', 'jobs-v5', 'jobs-upgraded-v1', 'mt-jobs-v1', 'mt-jobs-v2', 'legacy_jobs'];

export function migrateOldJobs(): Job[] {
  const cur = load<Job[]>(KEYS.jobs, []);
  const ids = new Set(cur.map((j) => String(j.id)));
  const merged = [...cur];
  let count = 0;

  for (const key of OLD_KEYS) {
    try {
      const old = load<Partial<Job>[]>(key, []);
      if (!Array.isArray(old)) continue;
      for (const j of old) {
        const id = String(j.id || Date.now());
        if (ids.has(id)) continue;
        merged.push({
          ...j,
          id,
          source: j.source || 'Google',
          // Older builds stored the tire cost under a bare `cost` field.
          tireCost: j.tireCost || (j as { cost?: number }).cost || 0,
          miscCost: j.miscCost || 0,
        } as Job);
        ids.add(id);
        count++;
      }
    } catch {
      /* unreadable legacy key — skip it and keep going */
    }
  }

  if (count > 0) persist(KEYS.jobs, merged);
  return merged;
}
