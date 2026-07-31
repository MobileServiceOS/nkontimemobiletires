// src/pages/CustomerProfile.tsx
// ═══════════════════════════════════════════════════════════════════
//  One customer: what they are worth, what they drive, what to know
//  before arriving, and every job they have had. Ported from MSOS.
//
//  The editable fields write to a CustomerOverride — the derived half
//  (totals, visits, usual size) is never stored, so nothing here can
//  contradict the job history it came from.
//
//  Quick notes exist because the useful facts about a repeat customer
//  are logistical, not financial: the gate code, where the wheel-lock
//  key lives, which tire the TPMS sensor plays up on.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useState, type CSSProperties } from 'react';
import { money } from '@/lib/format';
import { deriveVipProgress } from '@/lib/customerInsights';
import { isStatusCancelled, isStatusUncollected } from '@/lib/jobStatus';
import { telHref } from '@/lib/phone';
import { jobGrossProfit } from '@/lib/pricing';
import type { Customer, CustomerOverride, Job, Settings } from '@/types';

interface Props {
  customer: Customer;
  settings: Settings;
  onBack: () => void;
  onSaveOverride: (patch: CustomerOverride) => void;
  onRepeatJob: (job: Job) => void;
  onReview: (job: Job) => void;
}

const inp: CSSProperties = {
  width: '100%', border: '1px solid var(--border)', background: 'var(--s3)',
  color: 'var(--t1)', borderRadius: 'var(--r3)', padding: '10px 12px', outline: 'none', fontSize: 14,
};

const lbl: CSSProperties = {
  fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px',
  color: 'var(--t2)', marginBottom: 5, display: 'block',
};

const kpiBox: CSSProperties = {
  background: 'var(--s2)', border: '1px solid var(--border)', borderRadius: 12, padding: '11px 13px',
};

const kpiLabel: CSSProperties = {
  fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.6px', color: 'var(--t3)',
};

const kpiNum: CSSProperties = {
  fontSize: 19, fontWeight: 800, fontFamily: '"IBM Plex Mono",monospace',
  letterSpacing: '-1px', lineHeight: 1.15,
};

const TIER_COLOR: Record<string, string> = {
  Platinum: '#a855f7',
  Gold: 'var(--gold)',
  Standard: 'var(--t3)',
};

/** Fields backed by CustomerOverride, rendered as a labelled grid. */
const QUICK_FIELDS: [keyof CustomerOverride, string, string][] = [
  ['vehicleMakeModel', 'Vehicle', 'e.g. BMW 3 Series'],
  ['preferredPaymentMethod', 'Pays with', 'Cash, Zelle…'],
  ['gateCode', 'Gate code', '#1234'],
  ['apartmentNumber', 'Apt / unit', '4B'],
  ['wheelLockKeyLocation', 'Wheel lock key', 'Glovebox'],
  ['tpmsNotes', 'TPMS notes', 'Front left sensor weak'],
];

export function CustomerProfile({ customer: c, settings, onBack, onSaveOverride, onRepeatJob, onReview }: Props) {
  const [draft, setDraft] = useState<CustomerOverride>({ id: c.id });
  const [dirty, setDirty] = useState(false);

  // Reset the draft when navigating between customers, so edits cannot
  // leak from one profile onto the next.
  useEffect(() => {
    setDraft({
      id: c.id,
      name: c.name,
      companyName: c.companyName,
      email: c.email,
      addressLine: c.addressLine,
      note: c.note,
      tags: c.tags,
      gateCode: c.gateCode,
      apartmentNumber: c.apartmentNumber,
      wheelLockKeyLocation: c.wheelLockKeyLocation,
      tpmsNotes: c.tpmsNotes,
      preferredPaymentMethod: c.preferredPaymentMethod,
      vehicleMakeModel: c.vehicleMakeModel,
    });
    setDirty(false);
  }, [c.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: keyof CustomerOverride, v: string) => {
    setDraft((p) => ({ ...p, [k]: v }));
    setDirty(true);
  };

  const save = () => {
    onSaveOverride({ ...draft, id: c.id, updatedAt: Date.now() });
    setDirty(false);
  };

  const progress = deriveVipProgress(c.lifetimeRevenue);
  const unpaid = c.jobs.filter((j) => isStatusUncollected(j.status));
  const owed = unpaid.reduce((t, j) => t + Number(j.revenue || 0), 0);

  return (
    <div className="screen">
      <div className="page page-enter">

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <button className="btn sm" onClick={onBack}>← Back</button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: 'var(--t1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {c.name}
            </div>
            <div style={{ fontSize: 11, color: 'var(--t3)', fontFamily: '"IBM Plex Mono",monospace' }}>
              {c.phoneDisplay || 'no phone on file'}
              {c.usualCity ? ` · ${c.usualCity}` : ''}
            </div>
          </div>
          {c.phone && <a href={telHref(c.phone)} className="btn primary sm" style={{ textDecoration: 'none' }}>Call</a>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 12 }}>
          <div style={kpiBox}>
            <div style={kpiLabel}>Lifetime</div>
            <div style={{ ...kpiNum, color: 'var(--t1)' }}>{money(c.lifetimeRevenue)}</div>
            <div style={{ fontSize: 9, color: 'var(--green)' }}>{money(c.lifetimeProfit)} profit</div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>Visits</div>
            <div style={{ ...kpiNum, color: 'var(--t1)' }}>{c.jobCount}</div>
            <div style={{ fontSize: 9, color: 'var(--t3)' }}>
              {c.avgDaysBetweenJobs != null
                ? `~${c.avgDaysBetweenJobs}d apart`
                : c.scheduledCount > 0 && c.jobCount === 0
                  ? `${c.scheduledCount} booked`
                  : 'first visit'}
            </div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>Last seen</div>
            <div style={{ ...kpiNum, color: c.jobCount > 0 && c.status === 'Inactive' ? 'var(--red)' : 'var(--t1)' }}>
              {Number.isFinite(c.daysSinceLastJob) ? `${c.daysSinceLastJob}d` : '—'}
            </div>
            <div style={{ fontSize: 9, color: 'var(--t3)' }}>{c.lastJobAt || 'not yet serviced'}</div>
          </div>
        </div>

        <div className="card card-pad" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <span style={{ fontSize: 12, fontWeight: 800, color: TIER_COLOR[c.vipTier], letterSpacing: '.5px' }}>
              {c.vipTier.toUpperCase()}
            </span>
            <span style={{ fontSize: 11, color: 'var(--t3)', marginLeft: 8 }}>
              {progress.nextTier
                ? `${money(progress.remaining)} to ${progress.nextTier}`
                : 'top tier'}
            </span>
          </div>
          {owed > 0 && <span className="pill gold">{money(owed)} owed</span>}
        </div>

        {/* ── Quick notes ─────────────────────────────────────────── */}
        <div className="section-label">Details</div>
        <div className="card card-pad stack">
          <div>
            <label style={lbl}>Name</label>
            <input type="text" value={draft.name ?? ''} onChange={(e) => set('name', e.target.value)} style={inp} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {QUICK_FIELDS.map(([key, label, placeholder]) => (
              <div key={key}>
                <label style={lbl}>{label}</label>
                <input
                  type="text"
                  value={(draft[key] as string) ?? ''}
                  onChange={(e) => set(key, e.target.value)}
                  placeholder={placeholder}
                  style={inp}
                />
              </div>
            ))}
          </div>

          <div>
            <label style={lbl}>Address</label>
            <input type="text" value={draft.addressLine ?? ''} onChange={(e) => set('addressLine', e.target.value)} style={inp} />
          </div>

          <div>
            <label style={lbl}>Note</label>
            <textarea
              rows={2}
              value={draft.note ?? ''}
              onChange={(e) => set('note', e.target.value)}
              placeholder="Anything worth remembering next time"
              style={{ ...inp, resize: 'vertical', minHeight: 54 }}
            />
          </div>

          <button className="btn primary press-scale" onClick={save} disabled={!dirty}>
            {dirty ? 'Save details' : 'Saved'}
          </button>
        </div>

        {/* ── Usual pattern ───────────────────────────────────────── */}
        {(c.usualService || c.usualTireSize || c.usualVehicleType) && (
          <>
            <div className="section-label">Usually</div>
            <div className="card card-pad">
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12, color: 'var(--t2)' }}>
                {c.usualService && <span className="pill gray">{c.usualService}</span>}
                {c.usualVehicleType && <span className="pill gray">{c.usualVehicleType}</span>}
                {c.usualTireSize && <span className="pill gray" style={{ fontFamily: '"IBM Plex Mono",monospace' }}>{c.usualTireSize}</span>}
              </div>
            </div>
          </>
        )}

        {/* ── Service history ─────────────────────────────────────── */}
        <div className="section-label">Service history</div>
        <div className="stack">
          {c.jobs.map((j) => {
            const profit = jobGrossProfit(j, settings);
            return (
              <div key={j.id} className="job-row card-anim">
                <div className="job-icon">🛞</div>
                <div className="job-main">
                  <div className="job-title">{j.service || 'Tire Service'}</div>
                  <div className="job-meta">
                    {j.date}
                    {j.area ? ` · ${j.area}` : ''}
                    {j.tireSize ? ` · ${j.tireSize}` : ''}
                    {j.qty > 1 ? ` ×${j.qty}` : ''}
                  </div>
                  <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span className={`pill ${profit >= 70 ? 'green' : profit >= 40 ? 'orange' : 'red'}`}>{money(profit)}</span>
                    {isStatusUncollected(j.status) && <span className="pill gold">{j.status}</span>}
                    {isStatusCancelled(j.status) && <span className="pill red">Cancelled</span>}
                  </div>
                  <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
                    <button className="btn sm" onClick={() => onRepeatJob(j)}>↻ Repeat</button>
                    {j.customerPhone && <button className="btn sm" onClick={() => onReview(j)}>⭐ Review</button>}
                  </div>
                </div>
                <div className="job-right">
                  <div style={{ fontFamily: '"IBM Plex Mono",monospace', fontSize: 17, fontWeight: 700, color: 'var(--t1)', letterSpacing: '-1px' }}>
                    {money(j.revenue || 0)}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--t3)', marginTop: 3 }}>{j.payment || ''}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
