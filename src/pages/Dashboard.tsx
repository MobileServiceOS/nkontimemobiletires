// src/pages/Dashboard.tsx
// ═══════════════════════════════════════════════════════════════════
//  The home screen — this week's money, and the next thing to do.
//
//  The hero number is EARNED profit: it deliberately excludes jobs that
//  are still Pending Payment, which are shown on their own line below.
//  Counting uncollected work as earned is how an operator ends a good
//  week with an empty bank account.
//
//  Everything under the hero is an alert or a shortcut, ordered by how
//  much money it moves: log a job, quote a job, collect what is owed,
//  reorder the stock that keeps selling out.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useMemo, useRef, useState } from 'react';
import { CallCounter } from '@/components/CallCounter';
import { EmptyState } from '@/components/EmptyState';
import { ProgressRing } from '@/components/ProgressRing';
import { QuickQuote, type PriceMode } from '@/components/QuickQuote';
import { BUSINESS } from '@/config/business';
import { DEFAULT_SERVICE_PRICING } from '@/config/defaults';
import { FLAGS, SERVICE_KEYS, VEHICLE_TYPES, shortService } from '@/config/services';
import { TODAY, clamp, fmtTime, money, r2 } from '@/lib/format';
import { isStatusActive, isStatusCancelled, isStatusPaid, isStatusUncollected } from '@/lib/jobStatus';
import { jobGrossProfit } from '@/lib/pricing';
import { overdueSchedule, todaysSchedule, upcomingSchedule } from '@/lib/schedule';
import { normalizeTireSize } from '@/lib/tireSize';
import { useCountUp } from '@/lib/useCountUp';
import { getWeekStart, nextFriday, weekLabel, weekSummary } from '@/lib/week';
import type { InventoryItem, Job, QuotableJob, Settings, TabId } from '@/types';

interface Props {
  jobs: Job[];
  settings: Settings;
  setTab: (t: TabId) => void;
  onRepeat: (job: Job) => void;
  inventory: InventoryItem[];
  onStartJob: (draft: QuotableJob) => void;
}

const mono12: React.CSSProperties = {
  fontFamily: '"IBM Plex Mono",monospace', fontSize: 12, fontWeight: 700, flexShrink: 0,
};

/** One booked-work row. The left rule colour carries the urgency. */
const scheduleRow = (accent: string): React.CSSProperties => ({
  display: 'flex', alignItems: 'center', gap: 10,
  padding: '11px 13px', cursor: 'pointer',
  borderBottom: '1px solid var(--border2)',
  borderLeft: `3px solid ${accent}`,
});

const BLANK_QUOTE: QuotableJob = {
  service: 'Flat Tire Repair',
  vehicleType: 'Car',
  tireSource: 'Customer supplied',
  miles: '', tireCost: '', miscCost: '', qty: 1, revenue: '',
  emergency: false, lateNight: false, highway: false, weekend: false,
};

export function Dashboard({ jobs, settings, setTab, onRepeat, inventory, onStartJob }: Props) {
  const [qqForm, setQqForm] = useState<QuotableJob>(BLANK_QUOTE);
  const [qqMode, setQqMode] = useState<PriceMode>('suggested');

  const qqChange = (k: string, v: unknown) => setQqForm((p) => ({ ...p, [k]: v }));
  const qqApply = (price: string) => setQqForm((p) => ({ ...p, revenue: price }));

  const safeJobs = Array.isArray(jobs) ? jobs : [];
  const wsd = settings?.weekStartDay;
  const today = TODAY();
  const thisWeek = getWeekStart(today, wsd);

  const weekJobs = useMemo(() => safeJobs.filter((j) => getWeekStart(j.date, wsd) === thisWeek), [safeJobs, thisWeek, wsd]);
  const todayJobs = useMemo(
    () => safeJobs.filter((j) => j.date === today && isStatusActive(j.status)),
    [safeJobs, today],
  );

  // Booked work, kept apart from the money. A scheduled job is not
  // revenue until it has been done.
  const todaySchedule = useMemo(() => todaysSchedule(safeJobs, today), [safeJobs, today]);
  const upcoming = useMemo(() => upcomingSchedule(safeJobs, today).slice(0, 5), [safeJobs, today]);
  const overdue = useMemo(() => overdueSchedule(safeJobs, today), [safeJobs, today]);

  // Earned = collected, not cancelled, and actually done. Pending is
  // tracked separately so the headline is money that arrived.
  const earnedJobs = useMemo(
    () => weekJobs.filter((j) => !isStatusUncollected(j.status) && isStatusActive(j.status)),
    [weekJobs],
  );
  const pendingWk = useMemo(() => weekJobs.filter((j) => isStatusUncollected(j.status)), [weekJobs]);

  const totals = useMemo(() => weekSummary(earnedJobs, settings), [earnedJobs, settings]);
  const pendingProfit = useMemo(
    () => pendingWk.reduce((s, j) => s + jobGrossProfit(j, settings), 0),
    [pendingWk, settings],
  );

  const avgProfit = earnedJobs.length ? r2(totals.grossProfit / earnedJobs.length) : 0;
  const goalPct = clamp((totals.grossProfit / (settings.weeklyGoal || 1)) * 100, 0, 100);
  const jobsNeeded = avgProfit > 0
    ? Math.max(0, Math.ceil(((settings.weeklyGoal || 0) - totals.grossProfit) / avgProfit))
    : null;

  const sources = useMemo(() => {
    const m: Record<string, number> = {};
    safeJobs.forEach((j) => { const s = j.source || 'Other'; m[s] = (m[s] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [safeJobs]);
  const maxSrc = sources.length ? sources[0][1] : 1;

  const recent = useMemo(
    () => [...safeJobs].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)).slice(0, 5),
    [safeJobs],
  );
  const lastJob = recent.length ? recent[0] : null;

  const top5Tires = useMemo(() => {
    const counts: Record<string, number> = {};
    safeJobs.forEach((j) => {
      if (j.tireSize) counts[j.tireSize] = (counts[j.tireSize] || 0) + Number(j.qty || 1);
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([size, sold], i) => ({ id: `bs${i}`, size, sold }));
  }, [safeJobs]);

  const pendingJobs = useMemo(() => safeJobs.filter((j) => isStatusUncollected(j.status)), [safeJobs]);
  const pendingTotal = pendingJobs.reduce((s, j) => s + Number(j.revenue || 0), 0);

  // Restock alert: only for sizes that actually SELL. A size at zero that
  // nobody asks for is not a problem worth a red banner.
  const lowStock = useMemo(() => {
    const inv = Array.isArray(inventory) ? inventory : [];
    const byNormSize: Record<string, number> = {};
    inv.forEach((i) => {
      const n = normalizeTireSize(i.size);
      if (!n) return;
      byNormSize[n] = (byNormSize[n] || 0) + Number(i.qty || 0);
    });
    const alerts: { size: string; onHand: number; soldCount: number }[] = [];
    top5Tires.forEach((t) => {
      const n = normalizeTireSize(t.size);
      if (!n) return;
      const onHand = byNormSize[n] || 0;
      if (onHand <= 1) alerts.push({ size: t.size, onHand, soldCount: t.sold });
    });
    return alerts.slice(0, 3);
  }, [top5Tires, inventory]);

  const lastWeekStart = useMemo(() => {
    const d = new Date(`${thisWeek}T12:00:00`);
    d.setDate(d.getDate() - 7);
    return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  }, [thisWeek]);
  const lastWeekJobs = useMemo(
    () => safeJobs.filter((j) => getWeekStart(j.date, wsd) === lastWeekStart),
    [safeJobs, lastWeekStart, wsd],
  );
  const lastWeekGross = lastWeekJobs.reduce((s, j) => s + jobGrossProfit(j, settings), 0);
  const wowChange = lastWeekGross > 0 ? Math.round(((totals.grossProfit - lastWeekGross) / lastWeekGross) * 100) : 0;

  const ringColor = goalPct >= 100 ? 'var(--green)' : goalPct >= 60 ? 'var(--blue)' : 'var(--amber)';
  const animatedProfit = useCountUp(totals.grossProfit, 800);

  // Flash + buzz the hero when profit rises — the reward for saving a job.
  const prevProfitRef = useRef(totals.grossProfit);
  useEffect(() => {
    const prev = prevProfitRef.current;
    if (totals.grossProfit > prev + 0.5) {
      const el = document.getElementById('nk-hero-amount');
      if (el) {
        el.classList.remove('ticker-up');
        void el.offsetWidth; // force reflow so the animation restarts
        el.classList.add('ticker-up');
      }
      try { navigator.vibrate?.(10); } catch { /* unsupported */ }
    }
    prevProfitRef.current = totals.grossProfit;
  }, [totals.grossProfit]);

  const shareWeek = async () => {
    const topSvc = (() => {
      const counts: Record<string, number> = {};
      weekJobs.forEach((j) => { counts[j.service] = (counts[j.service] || 0) + 1; });
      const arr = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      return arr.length ? `${arr[0][0]} (${arr[0][1]})` : '';
    })();
    const msg =
      `${BUSINESS.name} · ${weekLabel(thisWeek)}\n` +
      `${weekJobs.length} jobs · ${money(totals.revenue)} rev · ${money(totals.grossProfit)} profit` +
      (topSvc ? `\nTop: ${topSvc}` : '');
    try {
      if (navigator.share) await navigator.share({ text: msg });
      else if (navigator.clipboard) await navigator.clipboard.writeText(msg);
    } catch { /* user dismissed the share sheet */ }
  };

  return (
    <div className="screen">
      <div className="page page-enter">

        {/* ── Hero: this week's earned profit ─────────────────────── */}
        <div className="pro-hero card-anim premium-grain" id="nk-hero">
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 22, gap: 16 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <div className="t-label" style={{ color: 'var(--blue)' }}>This Week</div>
                {wowChange !== 0 && (
                  <div
                    style={{
                      fontSize: 10, fontWeight: 800,
                      color: wowChange > 0 ? 'var(--green)' : 'var(--red)',
                      background: wowChange > 0 ? 'var(--green-dim)' : 'var(--red-dim)',
                      padding: '3px 9px', borderRadius: 999, letterSpacing: '.3px',
                    }}
                  >
                    {wowChange > 0 ? '▲' : '▼'} {Math.abs(wowChange)}%
                  </div>
                )}
              </div>

              <div className={`hero-amount${goalPct >= 100 ? ' target-hit' : ''}`} id="nk-hero-amount">
                <span className="currency">$</span>{Math.floor(animatedProfit).toLocaleString()}
              </div>

              <div className="t-meta" style={{ marginTop: 10, color: 'var(--t3)' }}>
                earned · {earnedJobs.length} paid job{earnedJobs.length !== 1 ? 's' : ''} · {money(totals.revenue)} rev
              </div>

              {pendingProfit > 0 && (
                <div className="t-meta" style={{ marginTop: 4, color: 'var(--gold)', fontWeight: 700 }}>
                  + {money(pendingProfit)} pending · {pendingWk.length} job{pendingWk.length !== 1 ? 's' : ''} to collect
                </div>
              )}
            </div>

            <ProgressRing size={88} stroke={6} pct={goalPct} color={ringColor}>
              <div className="num" style={{ fontSize: 18, fontWeight: 700, color: 'var(--t1)', letterSpacing: '-1px', lineHeight: 1 }}>
                {Math.round(goalPct)}%
              </div>
              <div className="t-label" style={{ fontSize: 8, letterSpacing: '.5px', marginTop: 2 }}>Goal</div>
            </ProgressRing>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, padding: '16px 0 4px', borderTop: '1px solid var(--border)' }}>
            <div style={{ textAlign: 'center' }}>
              <div className="num" style={{ fontSize: 18, fontWeight: 700, color: 'var(--t1)', letterSpacing: '-1px' }}>{money(totals.revenue)}</div>
              <div className="t-label" style={{ marginTop: 4 }}>Revenue</div>
            </div>
            <div style={{ textAlign: 'center', borderLeft: '1px solid var(--border)', borderRight: '1px solid var(--border)' }}>
              <div className="num" style={{ fontSize: 18, fontWeight: 700, color: 'var(--red)', letterSpacing: '-1px' }}>{money(totals.directCosts)}</div>
              <div className="t-label" style={{ marginTop: 4 }}>Costs</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div className="num" style={{ fontSize: 18, fontWeight: 700, color: 'var(--blue)', letterSpacing: '-1px' }}>
                {jobsNeeded ?? '—'}
              </div>
              <div className="t-label" style={{ marginTop: 4 }}>To Goal</div>
            </div>
          </div>

          {goalPct >= 100 && (
            <div style={{ textAlign: 'center', marginTop: 14, animation: 'scaleIn .4s ease' }}>
              <span
                style={{
                  background: 'var(--green-dim)', color: 'var(--green)', padding: '6px 16px',
                  borderRadius: 999, fontSize: 12, fontWeight: 800,
                  border: '1px solid rgba(34,197,94,.25)', letterSpacing: '.3px',
                }}
              >
                🎯 GOAL HIT
              </span>
            </div>
          )}
        </div>

        {/* ── Primary actions ─────────────────────────────────────── */}
        <div className="card-anim" style={{ marginBottom: 16, display: 'flex', gap: 8 }}>
          <button className="cta-btn press-scale" onClick={() => setTab('add')} style={{ flex: lastJob ? 2 : 1 }}>
            <span style={{ fontSize: 18 }}>＋</span>
            <span>New Job</span>
          </button>
          {lastJob && (
            <button
              className="press-scale"
              onClick={() => onRepeat(lastJob)}
              title="Clone last job"
              style={{
                flex: 1, background: 'var(--card)', color: 'var(--t1)',
                border: '1px solid var(--border)', borderRadius: 'var(--r3)', padding: '15px 14px',
                fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center',
                justifyContent: 'center', gap: 6, cursor: 'pointer',
              }}
            >
              ↻ Repeat
            </button>
          )}
        </div>

        {/* ── Booked work ─────────────────────────────────────────── */}
        {(todaySchedule.length > 0 || overdue.length > 0 || upcoming.length > 0) && (
          <div className="card-anim" style={{ marginBottom: 14 }}>
            <div className="section-label" style={{ marginTop: 0 }}>
              {todaySchedule.length > 0 ? "Today's schedule" : 'Booked'}
            </div>
            <div className="card" style={{ padding: 0 }}>
              {/* A booking whose day has passed and was never closed out —
                  the most actionable row on the screen, so it goes first. */}
              {overdue.map((j) => (
                <div key={j.id} style={scheduleRow('var(--red)')} onClick={() => onRepeat(j)}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--t1)' }}>
                      {j.service}{j.customerName ? ` — ${j.customerName}` : ''}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--red)', marginTop: 2 }}>
                      Overdue · booked {j.date}{j.startTime ? ` ${fmtTime(j.startTime)}` : ''}
                    </div>
                  </div>
                  <span className="pill red">Chase</span>
                </div>
              ))}

              {todaySchedule.map((j) => (
                <div key={j.id} style={scheduleRow('var(--blue)')} onClick={() => onRepeat(j)}>
                  <div style={{ minWidth: 58, fontFamily: '"IBM Plex Mono",monospace', fontSize: 12, fontWeight: 700, color: 'var(--blue)' }}>
                    {j.startTime ? fmtTime(j.startTime) : '—'}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--t1)' }}>
                      {j.service}{j.customerName ? ` — ${j.customerName}` : ''}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 2 }}>
                      {j.area}{j.tireSize ? ` · ${j.tireSize}` : ''}
                    </div>
                  </div>
                  <span style={{ ...mono12, color: 'var(--t2)' }}>{money(j.revenue || 0)}</span>
                </div>
              ))}

              {/* Future bookings — context, not today's work. */}
              {upcoming.filter((j) => j.date > today).slice(0, 3).map((j) => (
                <div key={j.id} style={scheduleRow('var(--border)')} onClick={() => onRepeat(j)}>
                  <div style={{ minWidth: 58, fontSize: 11, color: 'var(--t3)', fontFamily: '"IBM Plex Mono",monospace' }}>
                    {j.date.slice(5)}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: 'var(--t2)' }}>
                      {j.service}{j.customerName ? ` — ${j.customerName}` : ''}
                    </div>
                  </div>
                  <span style={{ ...mono12, color: 'var(--t3)' }}>{money(j.revenue || 0)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <CallCounter jobsToday={todayJobs.length} />

        {/* ── Quick Quote ─────────────────────────────────────────── */}
        <div className="card-anim">
          <div className="section-label" style={{ marginTop: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>Quick Quote</span>
            {Number(qqForm.revenue || 0) > 0 && (
              <button
                className="btn primary sm press-scale"
                style={{ fontSize: 11, padding: '4px 12px' }}
                onClick={() => {
                  onStartJob(qqForm);
                  setQqForm(BLANK_QUOTE);
                  setQqMode('suggested');
                }}
              >
                Start Job →
              </button>
            )}
          </div>

          <div style={{ marginBottom: 4 }}>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
              {SERVICE_KEYS
                .filter((s) => {
                  const sp = (settings.servicePricing || {})[s] || DEFAULT_SERVICE_PRICING[s];
                  return sp && sp.enabled !== false && s !== 'Other';
                })
                .slice(0, 5)
                .map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`chip press-scale${qqForm.service === s ? ' active' : ''}`}
                    onClick={() => qqChange('service', s)}
                    style={{ fontSize: 11, padding: '5px 10px' }}
                  >
                    {shortService(s)}
                  </button>
                ))}
            </div>

            <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
              {VEHICLE_TYPES.map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`chip press-scale${qqForm.vehicleType === v ? ' active' : ''}`}
                  onClick={() => qqChange('vehicleType', v)}
                  style={{ fontSize: 11, padding: '5px 10px' }}
                >
                  {v}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
              {FLAGS.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={`chip press-scale${qqForm[k] ? ' active' : ''}`}
                  onClick={() => qqChange(k, !qqForm[k])}
                  style={{ fontSize: 10, padding: '4px 8px' }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <QuickQuote
            form={qqForm}
            settings={settings}
            onApply={qqApply}
            onFormChange={qqChange}
            priceMode={qqMode}
            setPriceMode={setQqMode}
          />
        </div>

        {/* ── Today ───────────────────────────────────────────────── */}
        {todayJobs.length > 0 && (
          <div className="card-anim">
            <div className="section-label" style={{ marginTop: 0 }}>Today</div>
            <div className="mini-grid">
              <div className="mini-box"><strong>{todayJobs.length}</strong><span>Jobs</span></div>
              <div className="mini-box"><strong>{money(todayJobs.reduce((s, j) => s + Number(j.revenue || 0), 0))}</strong><span>Revenue</span></div>
              <div className="mini-box"><strong style={{ color: 'var(--green)' }}>{money(todayJobs.reduce((s, j) => s + jobGrossProfit(j, settings), 0))}</strong><span>Profit</span></div>
              <div className="mini-box"><strong>{todayJobs.filter((j) => isStatusPaid(j.status)).length}</strong><span>Done</span></div>
            </div>
          </div>
        )}

        {/* ── Money owed ──────────────────────────────────────────── */}
        {pendingJobs.length > 0 && (
          <div className="pending-banner card-anim press-scale" style={{ cursor: 'pointer' }} onClick={() => setTab('history')}>
            <div>
              <div className="pending-banner-title">⏳ {pendingJobs.length} Pending</div>
              <div className="pending-banner-sub">{money(pendingTotal)} to collect</div>
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)' }}>Collect →</span>
          </div>
        )}

        {/* ── Restock alert ───────────────────────────────────────── */}
        {lowStock.length > 0 && (
          <div
            className="card-anim press-scale"
            onClick={() => setTab('inventory')}
            style={{
              cursor: 'pointer',
              background: 'linear-gradient(135deg,rgba(220,38,38,.12),rgba(220,38,38,.04))',
              border: '1px solid rgba(220,38,38,.3)', borderRadius: 'var(--r2)',
              padding: '12px 16px', marginBottom: 14,
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#ef4444', textTransform: 'uppercase', letterSpacing: '.8px' }}>
                ⚠ Low Stock — Top Sellers
              </div>
              <div style={{ fontSize: 11, color: 'var(--t2)', marginTop: 3, fontFamily: '"IBM Plex Mono",monospace' }}>
                {lowStock.map((a) => `${a.size} (${a.onHand === 0 ? 'out' : a.onHand})`).join(' · ')}
              </div>
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#ef4444', flexShrink: 0 }}>Order →</span>
          </div>
        )}

        {/* ── Weekly target ───────────────────────────────────────── */}
        <div className="card card-anim">
          <div className="card-pad">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div className="kpi-label">Weekly Target</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                  <span style={{ fontFamily: '"IBM Plex Mono",monospace', fontSize: 20, fontWeight: 700, color: 'var(--t1)', letterSpacing: '-1px' }}>
                    {money(totals.grossProfit)}
                  </span>
                  <span style={{ fontSize: 12, color: 'var(--t3)' }}>/ {money(settings.weeklyGoal)}</span>
                </div>
              </div>
              <div style={{ fontSize: 11, color: 'var(--t3)' }}>{nextFriday()}</div>
            </div>
            <div className="goal-track" style={{ marginTop: 12, marginBottom: 6 }}>
              <div className={`goal-fill ${goalPct >= 100 ? 'full' : goalPct >= 50 ? 'mid' : 'low'}`} style={{ width: `${goalPct}%` }} />
            </div>
          </div>
        </div>

        {/* ── Best sellers ────────────────────────────────────────── */}
        {top5Tires.length > 0 && (
          <div className="card-anim">
            <div className="section-label">Best Sellers</div>
            <div className="card">
              {top5Tires.map((t, i) => (
                <div key={t.id} className="card-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 26, height: 26, borderRadius: 8, flexShrink: 0,
                        background: i === 0 ? 'var(--blue-dim)' : 'var(--s3)',
                        color: i === 0 ? 'var(--blue)' : 'var(--t3)',
                        border: i === 0 ? '1px solid rgba(79,142,247,.25)' : '1px solid var(--border)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 10, fontWeight: 800,
                      }}
                    >
                      {i + 1}
                    </div>
                    <div style={{ fontFamily: '"IBM Plex Mono",monospace', fontWeight: 700, fontSize: 14, color: 'var(--t1)', letterSpacing: '-.3px' }}>
                      {t.size || '—'}
                    </div>
                  </div>
                  <span style={{ fontFamily: '"IBM Plex Mono",monospace', fontSize: 12, color: 'var(--t2)', fontWeight: 700 }}>
                    {t.sold} sold
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Lead sources ────────────────────────────────────────── */}
        {sources.length > 0 && (
          <div className="card-anim">
            <div className="section-label">Lead Sources</div>
            <div className="card">
              <div className="card-pad">
                {sources.slice(0, 6).map(([srcName, count]) => (
                  <div className="source-bar" key={srcName}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--t2)', width: 130, flexShrink: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {srcName}
                    </div>
                    <div className="source-bar-track">
                      <div className="source-bar-fill" style={{ width: `${(count / maxSrc) * 100}%` }} />
                    </div>
                    <div style={{ fontFamily: '"IBM Plex Mono",monospace', fontSize: 11, color: 'var(--t3)', width: 20, textAlign: 'right', flexShrink: 0, fontWeight: 700 }}>
                      {count}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── Recent jobs ─────────────────────────────────────────── */}
        <div className="section-label card-anim" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>Recent Jobs</span>
          {weekJobs.length > 0 && (
            <button
              className="press-scale"
              onClick={shareWeek}
              style={{
                background: 'var(--s2)', border: '1px solid var(--border)', color: 'var(--t1)',
                borderRadius: 6, padding: '4px 10px', fontSize: 11, fontWeight: 700, cursor: 'pointer',
              }}
            >
              ↗ Share Week
            </button>
          )}
        </div>

        {recent.length > 0 ? (
          <div className="stack">
            {recent.map((job, idx) => {
              const profit = jobGrossProfit(job, settings);
              const pg = profit >= 70;
              const po = profit >= 40 && profit < 70;
              return (
                <div
                  className="job-row card-anim press-scale"
                  key={job.id || idx}
                  style={{ cursor: 'pointer', animationDelay: `${0.05 * idx}s` }}
                  onClick={() => onRepeat(job)}
                >
                  <div className="job-icon">🛞</div>
                  <div className="job-main">
                    <div className="job-title">{job.service || 'Tire Service'}</div>
                    <div className="job-meta">
                      {job.area || 'Lauderhill'} · {job.date || ''}
                      {job.startTime ? ` ${fmtTime(job.startTime)}` : ''}
                      {job.tireSize ? ` · ${job.tireSize}` : ''}
                    </div>
                    <div style={{ marginTop: 7, display: 'flex', gap: 6 }}>
                      <span className={`pill ${pg ? 'green' : po ? 'orange' : 'red'}`}>{money(profit)}</span>
                      {isStatusUncollected(job.status) && (
                        <span className="pill gold">{job.status === 'Pending' ? 'Pending' : job.status}</span>
                      )}
                      {isStatusCancelled(job.status) && <span className="pill red">Cancelled</span>}
                    </div>
                  </div>
                  <div className="job-right">
                    <div style={{ fontFamily: '"IBM Plex Mono",monospace', fontSize: 18, fontWeight: 700, color: 'var(--t1)', letterSpacing: '-1px' }}>
                      {money(job.revenue || 0)}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--t3)', marginTop: 3 }}>{job.payment || ''}</div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon="🛞"
            title="Your first job awaits"
            sub="Log a tire change, repair, or roadside call to start tracking your week."
            action={<button className="btn primary press-scale" onClick={() => setTab('add')}>Log First Job</button>}
          />
        )}
      </div>
    </div>
  );
}
