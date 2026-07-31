// src/lib/schedule.ts
// ═══════════════════════════════════════════════════════════════════
//  Selectors for booked work. Ported from Mobile Service OS.
//
//  MSOS carries a separate `appointmentDate` alongside the job date,
//  because a job there moves through a pipeline (Scheduled → En Route →
//  In Progress → Completed) and needs to remember when it was booked
//  after it has been done.
//
//  N&K logs a job once, and its `date` + `startTime` ARE the slot. So
//  scheduling here needs no new fields: a job with status 'Scheduled' is
//  a booking, and its existing date/time is when. Once it is worked, the
//  status changes and the same record becomes history.
//
//  Kept out of the components so the dashboard and any future schedule
//  view cannot disagree about what "today" and "upcoming" mean.
// ═══════════════════════════════════════════════════════════════════

import { isStatusScheduled } from '@/lib/jobStatus';
import type { Job } from '@/types';

/** Soonest first. Jobs with no time sort ahead of timed ones on the same
 *  day, which is where an untimed booking belongs — it has no slot yet. */
function bySlotAsc(a: Job, b: Job): number {
  return (a.date || '').localeCompare(b.date || '')
    || (a.startTime || '').localeCompare(b.startTime || '');
}

/** Bookings for `today` (YYYY-MM-DD), soonest first. */
export function todaysSchedule(jobs: readonly Job[] | null | undefined, today: string): Job[] {
  return (jobs || [])
    .filter((j) => isStatusScheduled(j.status) && j.date === today)
    .sort(bySlotAsc);
}

/**
 * Bookings from `fromDate` onward, soonest first. Omitting `fromDate`
 * returns every booking regardless of date — including ones already in
 * the past, which is deliberate: a booking whose day has passed and was
 * never marked done is exactly what needs chasing, so it must not
 * silently disappear from the list.
 */
export function upcomingSchedule(
  jobs: readonly Job[] | null | undefined,
  fromDate?: string,
): Job[] {
  return (jobs || [])
    .filter((j) => isStatusScheduled(j.status) && (!fromDate || (j.date || '') >= fromDate))
    .sort(bySlotAsc);
}

/** Bookings whose day has passed and were never closed out. */
export function overdueSchedule(jobs: readonly Job[] | null | undefined, today: string): Job[] {
  return (jobs || [])
    .filter((j) => isStatusScheduled(j.status) && (j.date || '') < today)
    .sort(bySlotAsc);
}
