// src/pages/Payouts.tsx
// ═══════════════════════════════════════════════════════════════════
//  What the owner actually takes home, week by week.
//
//  Net = gross profit − the week's share of monthly fixed overhead. That
//  overhead subtraction is the entire point of the screen: gross profit
//  is what the jobs made, net is what is left after the van insurance,
//  the ad spend and the storage unit have been paid.
//
//  Single-operator, so 100% of net is the owner's draw. The technician-
//  split logic in Mobile Service OS has no counterpart here.
// ═══════════════════════════════════════════════════════════════════

import { useMemo } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { money, r2 } from '@/lib/format';
import { weeklyFixed } from '@/lib/pricing';
import { groupByWeek, weekLabel, weekSummary } from '@/lib/week';
import type { Job, Settings } from '@/types';

interface Props {
  jobs: Job[];
  settings: Settings;
}

export function Payouts({ jobs, settings }: Props) {
  const groups = useMemo(() => groupByWeek(jobs, settings?.weekStartDay), [jobs, settings]);
  const ownerName = settings.ownerName || 'Owner';
  const fixed = weeklyFixed(settings);

  return (
    <div className="screen">
      <div className="page page-enter">
        <div className="section-label">Owner Payouts</div>

        <div className="card card-pad">
          <div style={{ fontSize: 12, color: 'var(--t3)', lineHeight: 1.5 }}>
            Net profit goes to <strong style={{ color: 'var(--t2)' }}>{ownerName}</strong> after direct costs and weekly fixed expenses.
          </div>
        </div>

        {groups.length === 0 && (
          <EmptyState icon="💰" title="No payouts yet" sub="Log jobs to see weekly payouts here." />
        )}

        {groups.map(([weekStart, weekJobs]) => {
          const sum = weekSummary(weekJobs, settings);
          const net = r2(sum.grossProfit - fixed);
          const netColor = net >= 0 ? 'var(--green)' : 'var(--red)';
          return (
            <div key={weekStart} className="card card-pad stack">
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '.5px' }}>
                {weekLabel(weekStart)}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, fontSize: 13 }}>
                <div style={{ color: 'var(--t2)' }}>Revenue</div>
                <div style={{ textAlign: 'right', fontFamily: '"IBM Plex Mono",monospace', color: 'var(--t1)' }}>{money(sum.revenue)}</div>

                <div style={{ color: 'var(--t2)' }}>Direct costs</div>
                <div style={{ textAlign: 'right', fontFamily: '"IBM Plex Mono",monospace', color: 'var(--t3)' }}>−{money(sum.directCosts)}</div>

                <div style={{ color: 'var(--t2)' }}>Weekly fixed</div>
                <div style={{ textAlign: 'right', fontFamily: '"IBM Plex Mono",monospace', color: 'var(--t3)' }}>−{money(fixed)}</div>

                <div style={{ fontWeight: 700, paddingTop: 6, borderTop: '1px solid var(--border)', color: 'var(--t1)' }}>Net</div>
                <div style={{ textAlign: 'right', fontFamily: '"IBM Plex Mono",monospace', fontWeight: 700, paddingTop: 6, borderTop: '1px solid var(--border)', color: netColor }}>
                  {money(net)}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, padding: '10px 12px', background: 'var(--s3)', borderRadius: 8, fontSize: 13 }}>
                <div style={{ color: 'var(--t2)' }}>{ownerName} payout</div>
                <div style={{ textAlign: 'right', fontFamily: '"IBM Plex Mono",monospace', fontWeight: 700, color: netColor }}>
                  {money(net)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
