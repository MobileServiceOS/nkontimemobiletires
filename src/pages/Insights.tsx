// src/pages/Insights.tsx
// ═══════════════════════════════════════════════════════════════════
//  The numbers behind the week. Ported from Mobile Service OS.
//
//  Ordered by what changes a decision: margin and the 8-week trend
//  first, then which work and which cities actually pay, then money
//  owed, then the forward projection.
//
//  Services rank by PROFIT, not revenue — a $600 job that spent $500 on
//  tires is worse than a $150 repair, and a revenue ranking hides that
//  exactly where it matters.
// ═══════════════════════════════════════════════════════════════════

import { useMemo, type CSSProperties } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { money } from '@/lib/format';
import { computeInsights } from '@/lib/insights';
import { TODAY } from '@/lib/format';
import { monthLabel, weekLabel } from '@/lib/week';
import type { Expense, Job, Settings } from '@/types';

interface Props {
  jobs: Job[];
  expenses: Expense[];
  settings: Settings;
}

const kpiBox: CSSProperties = {
  background: 'var(--s2)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px',
};

const kpiLabel: CSSProperties = {
  fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.6px', color: 'var(--t3)',
};

const kpiNum: CSSProperties = {
  fontSize: 21, fontWeight: 800, fontFamily: '"IBM Plex Mono",monospace',
  letterSpacing: '-1px', lineHeight: 1.15,
};

const kpiSub: CSSProperties = { fontSize: 10, color: 'var(--t3)', marginTop: 1 };

const rowStyle: CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  padding: '9px 0', borderBottom: '1px solid var(--border2)', fontSize: 13, gap: 8,
};

const mono: CSSProperties = { fontFamily: '"IBM Plex Mono",monospace', fontWeight: 700 };

export function Insights({ jobs, expenses, settings }: Props) {
  const today = TODAY();
  const ins = useMemo(
    () => computeInsights(jobs, expenses, settings, today),
    [jobs, expenses, settings, today],
  );

  if (jobs.length === 0) {
    return (
      <div className="screen">
        <div className="page page-enter">
          <EmptyState icon="📈" title="No data yet" sub="Log a few jobs and the trends show up here." />
        </div>
      </div>
    );
  }

  const peakRevenue = Math.max(1, ...ins.revenueTrend.map((w) => w.revenue));
  const netPositive = ins.cashFlow.projectedMonthlyNet >= 0;

  return (
    <div className="screen">
      <div className="page page-enter">
        <div className="section-label">Insights</div>

        {/* ── Headline ─────────────────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
          <div style={kpiBox}>
            <div style={kpiLabel}>Margin · 8 weeks</div>
            <div style={{ ...kpiNum, color: ins.marginPct >= 50 ? 'var(--green)' : ins.marginPct >= 30 ? 'var(--amber)' : 'var(--red)' }}>
              {ins.marginPct}%
            </div>
            <div style={kpiSub}>gross profit ÷ revenue</div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>Net · 8 weeks</div>
            <div style={{ ...kpiNum, color: ins.netProfit8w >= 0 ? 'var(--green)' : 'var(--red)', fontSize: 18 }}>
              {money(ins.netProfit8w)}
            </div>
            <div style={kpiSub}>after all expenses</div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>Repeat rate</div>
            <div style={{ ...kpiNum, color: 'var(--blue)' }}>{ins.repeat.pct}%</div>
            <div style={kpiSub}>{ins.repeat.repeat} of {ins.repeat.total} customers</div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>Jobs / day</div>
            <div style={{ ...kpiNum, color: 'var(--t1)' }}>{ins.dailyJobs.avgPerDay}</div>
            <div style={kpiSub}>{ins.dailyJobs.jobsThisWeek} this week</div>
          </div>
        </div>

        {/* ── 8-week trend ─────────────────────────────────────────── */}
        <div className="section-label">Revenue &amp; profit · 8 weeks</div>
        <div className="card card-pad">
          {ins.revenueTrend.map((w) => (
            <div key={w.weekStart} style={{ marginBottom: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                <span style={{ color: 'var(--t3)' }}>{weekLabel(w.weekStart).split(',')[0]}</span>
                <span style={{ ...mono, fontSize: 11, color: 'var(--t2)' }}>
                  {money(w.revenue)} · <span style={{ color: 'var(--green)' }}>{money(w.profit)}</span>
                </span>
              </div>
              {/* Profit is drawn INSIDE the revenue bar, so the ungreen
                  remainder is visibly what the job cost to do. */}
              <div style={{ height: 8, background: 'var(--s3)', borderRadius: 4, overflow: 'hidden', position: 'relative' }}>
                <div style={{ position: 'absolute', inset: 0, width: `${(w.revenue / peakRevenue) * 100}%`, background: 'var(--blue-dim)', borderRadius: 4 }} />
                <div style={{ position: 'absolute', inset: 0, width: `${(Math.max(0, w.profit) / peakRevenue) * 100}%`, background: 'var(--green)', borderRadius: 4 }} />
              </div>
            </div>
          ))}
          <div style={{ fontSize: 10, color: 'var(--t3)', marginTop: 4 }}>
            Bar = revenue · solid green = gross profit
          </div>
        </div>

        {/* ── Monthly ──────────────────────────────────────────────── */}
        {ins.monthly.length > 0 && (
          <>
            <div className="section-label">By month</div>
            <div className="card card-pad">
              {ins.monthly.slice().reverse().map((m) => (
                <div key={m.month} style={rowStyle}>
                  <span style={{ color: 'var(--t2)' }}>{monthLabel(m.month)}</span>
                  <span style={{ ...mono, fontSize: 12 }}>
                    <span style={{ color: 'var(--t1)' }}>{money(m.revenue)}</span>
                    {' · '}
                    <span style={{ color: 'var(--green)' }}>{money(m.profit)}</span>
                    <span style={{ color: 'var(--t3)' }}> · {m.count}j</span>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ── Services by profit ───────────────────────────────────── */}
        <div className="section-label">Most profitable work</div>
        <div className="card card-pad">
          {ins.topServices.slice(0, 8).map((s) => (
            <div key={s.service} style={rowStyle}>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--t2)' }}>
                {s.service}
                <span style={{ color: 'var(--t3)', fontSize: 11 }}> · {s.count}</span>
              </span>
              <span style={{ ...mono, fontSize: 12, color: 'var(--green)' }}>
                {money(s.profit)}
                <span style={{ color: 'var(--t3)', fontWeight: 400 }}> · {money(s.avgProfit)}/job</span>
              </span>
            </div>
          ))}
        </div>

        {/* ── Cities ───────────────────────────────────────────────── */}
        {ins.topCities.length > 0 && (
          <>
            <div className="section-label">Best cities</div>
            <div className="card card-pad">
              {ins.topCities.slice(0, 6).map((c) => (
                <div key={c.city} style={rowStyle}>
                  <span style={{ color: 'var(--t2)' }}>
                    {c.city}
                    <span style={{ color: 'var(--t3)', fontSize: 11 }}> · {c.count}</span>
                  </span>
                  <span style={{ ...mono, fontSize: 12, color: 'var(--green)' }}>{money(c.profit)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ── Lead sources ─────────────────────────────────────────── */}
        {ins.topSources.length > 0 && (
          <>
            <div className="section-label">Where the work comes from</div>
            <div className="card card-pad">
              {ins.topSources.slice(0, 6).map((s) => (
                <div key={s.source} style={rowStyle}>
                  <span style={{ color: 'var(--t2)' }}>
                    {s.source}
                    <span style={{ color: 'var(--t3)', fontSize: 11 }}> · {s.count}</span>
                  </span>
                  <span style={{ ...mono, fontSize: 12, color: 'var(--t1)' }}>{money(s.revenue)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* ── Money owed ───────────────────────────────────────────── */}
        {ins.unpaidTotal > 0 && (
          <>
            <div className="section-label">Money owed</div>
            <div className="card card-pad">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--t2)', fontWeight: 700 }}>Outstanding</span>
                <span style={{ ...mono, fontSize: 18, color: 'var(--gold)' }}>{money(ins.unpaidTotal)}</span>
              </div>
              {ins.unpaidAging.map((a) => (
                <div key={a.bucket} style={rowStyle}>
                  <span style={{ color: a.bucket === '60d+' && a.count > 0 ? 'var(--red)' : 'var(--t2)' }}>
                    {a.bucket}
                    <span style={{ color: 'var(--t3)', fontSize: 11 }}> · {a.count}</span>
                  </span>
                  <span style={{ ...mono, fontSize: 12, color: a.bucket === '60d+' && a.total > 0 ? 'var(--red)' : 'var(--t1)' }}>
                    {money(a.total)}
                  </span>
                </div>
              ))}
              <div style={{ fontSize: 10, color: 'var(--t3)', marginTop: 6 }}>
                Aged from the job date. Anything past 60 days rarely collects itself.
              </div>
            </div>
          </>
        )}

        {/* ── Cash-flow projection ─────────────────────────────────── */}
        <div className="section-label">Monthly run rate</div>
        <div className="card card-pad">
          <div style={rowStyle}>
            <span style={{ color: 'var(--t2)' }}>Revenue</span>
            <span style={{ ...mono, fontSize: 13, color: 'var(--t1)' }}>{money(ins.cashFlow.projectedMonthlyRevenue)}</span>
          </div>
          <div style={rowStyle}>
            <span style={{ color: 'var(--t2)' }}>Variable cost</span>
            <span style={{ ...mono, fontSize: 13, color: 'var(--t3)' }}>−{money(ins.cashFlow.projectedMonthlyVariableCost)}</span>
          </div>
          <div style={rowStyle}>
            <span style={{ color: 'var(--t2)' }}>Fixed overhead</span>
            <span style={{ ...mono, fontSize: 13, color: 'var(--t3)' }}>−{money(ins.cashFlow.recurringBurden)}</span>
          </div>
          <div style={{ ...rowStyle, borderBottom: 'none', paddingTop: 12 }}>
            <span style={{ color: 'var(--t1)', fontWeight: 700 }}>Net per month</span>
            <span style={{ ...mono, fontSize: 18, color: netPositive ? 'var(--green)' : 'var(--red)' }}>
              {money(ins.cashFlow.projectedMonthlyNet)}
            </span>
          </div>
          <div style={{ fontSize: 10, color: 'var(--t3)', marginTop: 4, lineHeight: 1.5 }}>
            A projection, not a ledger — the last {ins.cashFlow.basisWeeks} weeks restated
            as a monthly rate ({'×'}{4.33} weeks/month).
          </div>
        </div>

        {/* ── Lifetime ─────────────────────────────────────────────── */}
        <div className="section-label">All time</div>
        <div className="card card-pad">
          <div style={rowStyle}>
            <span style={{ color: 'var(--t2)' }}>Jobs completed</span>
            <span style={{ ...mono, fontSize: 13, color: 'var(--t1)' }}>{ins.allTime.jobs}</span>
          </div>
          <div style={rowStyle}>
            <span style={{ color: 'var(--t2)' }}>Revenue</span>
            <span style={{ ...mono, fontSize: 13, color: 'var(--t1)' }}>{money(ins.allTime.revenue)}</span>
          </div>
          <div style={{ ...rowStyle, borderBottom: 'none' }}>
            <span style={{ color: 'var(--t2)' }}>Gross profit</span>
            <span style={{ ...mono, fontSize: 13, color: 'var(--green)' }}>{money(ins.allTime.profit)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
