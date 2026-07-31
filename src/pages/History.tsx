// src/pages/History.tsx

import { useMemo } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { HistoryJobRow } from '@/components/HistoryJobRow';
import { money } from '@/lib/format';
import { groupByWeek, weekLabel, weekSummary } from '@/lib/week';
import type { Job, Settings } from '@/types';

interface Props {
  jobs: Job[];
  settings: Settings;
  onEdit: (job: Job) => void;
  onDelete: (job: Job) => void;
  onInvoice: (job: Job) => void;
  onReview: (job: Job) => void;
}

/** Jobs grouped by business week, newest first, with a revenue / profit
 *  subtotal per week — the same buckets Payouts pays against. */
export function History({ jobs, settings, onEdit, onDelete, onInvoice, onReview }: Props) {
  const groups = useMemo(() => groupByWeek(jobs, settings?.weekStartDay), [jobs, settings]);

  if (!jobs || jobs.length === 0) {
    return (
      <div className="screen">
        <div className="page page-enter">
          <EmptyState icon="📋" title="No jobs yet" sub="Logged jobs will appear here." />
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="page page-enter">
        <div className="section-label">Job History</div>
        {groups.map(([weekStart, weekJobs]) => {
          const sum = weekSummary(weekJobs, settings);
          return (
            <div key={weekStart} className="stack" style={{ marginBottom: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: 4 }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '.5px' }}>
                  {weekLabel(weekStart)}
                </div>
                <div style={{ fontSize: 12, color: 'var(--t3)', fontFamily: '"IBM Plex Mono",monospace' }}>
                  {money(sum.revenue)} · {money(sum.grossProfit)} P
                </div>
              </div>
              {weekJobs.map((j) => (
                <HistoryJobRow
                  key={j.id}
                  job={j}
                  settings={settings}
                  onEdit={onEdit}
                  onDelete={onDelete}
                  onInvoice={onInvoice}
                  onReview={onReview}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
