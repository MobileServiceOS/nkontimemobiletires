// src/components/HistoryJobRow.tsx

import { useState } from 'react';
import { fmtTime, money } from '@/lib/format';
import { isStatusCancelled, isStatusUncollected } from '@/lib/jobStatus';
import { isTireMaterialService, jobGrossProfit } from '@/lib/pricing';
import type { Job, Settings } from '@/types';

interface Props {
  job: Job;
  settings: Partial<Settings>;
  onEdit?: (job: Job) => void;
  onDelete?: (job: Job) => void;
  onInvoice?: (job: Job) => void;
  onReview?: (job: Job) => void;
}

/** Where the tires came from, as a glanceable badge. */
function tireSourceLabel(job: Job): string {
  if (job.tireSource === 'Inventory') {
    return Array.isArray(job.inventoryDeductions) && job.inventoryDeductions.length > 0
      ? '📦 From Inventory'
      : '📦 Inventory';
  }
  return job.tireSource === 'Customer supplied' ? '🚗 Customer' : '🛒 Outside';
}

/** A job in the history list. Actions stay collapsed behind a tap so a
 *  scrolling thumb cannot land on Delete. */
export function HistoryJobRow({ job, settings, onEdit, onDelete, onInvoice, onReview }: Props) {
  const [open, setOpen] = useState(false);
  const profit = jobGrossProfit(job, settings);
  const pg = profit >= 70;
  const po = profit >= 40 && profit < 70;

  return (
    <div className="job-row card-anim" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 13, cursor: 'pointer' }} onClick={() => setOpen(!open)}>
        <div className="job-icon">🛞</div>
        <div className="job-main">
          <div className="job-title">
            {job.service || 'Tire Service'}{job.customerName ? ` — ${job.customerName}` : ''}
          </div>
          <div className="job-meta">
            {job.area || ''} · {job.date || ''}
            {job.tireSize ? ` · ${job.tireSize}` : ''}
            {job.qty > 1 ? ` ×${job.qty}` : ''}
          </div>
          <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className={`pill ${pg ? 'green' : po ? 'orange' : 'red'}`}>{money(profit)}</span>
            {isStatusUncollected(job.status) && (
              <span className="pill gold">{job.status === 'Pending' ? 'Pending' : job.status}</span>
            )}
            {isStatusCancelled(job.status) && <span className="pill red">Cancelled</span>}
            {job.payment && <span className="pill gray">{job.payment}</span>}
            {job.tireSource && isTireMaterialService(job.service) && (
              <span className="pill gray">{tireSourceLabel(job)}</span>
            )}
          </div>
        </div>
        <div className="job-right">
          <div style={{ fontFamily: '"IBM Plex Mono",monospace', fontSize: 18, fontWeight: 700, color: 'var(--t1)', letterSpacing: '-1px' }}>
            {money(job.revenue || 0)}
          </div>
          <div style={{ fontSize: 10, color: 'var(--t3)', marginTop: 3 }}>
            {job.startTime ? fmtTime(job.startTime) : ''}
          </div>
        </div>
      </div>

      {open && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button className="btn sm" onClick={(e) => { e.stopPropagation(); onInvoice?.(job); }}>📄 Invoice</button>
          {job.customerPhone && (
            <button className="btn sm" onClick={(e) => { e.stopPropagation(); onReview?.(job); }}>⭐ Review SMS</button>
          )}
          <button className="btn sm" onClick={(e) => { e.stopPropagation(); onEdit?.(job); }}>✏️ Edit</button>
          <button className="btn sm danger" onClick={(e) => { e.stopPropagation(); onDelete?.(job); }}>🗑 Delete</button>
        </div>
      )}
    </div>
  );
}
