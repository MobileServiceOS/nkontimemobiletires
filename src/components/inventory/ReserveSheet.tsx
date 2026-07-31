// src/components/inventory/ReserveSheet.tsx
// ═══════════════════════════════════════════════════════════════════
//  Hold tires for upcoming work.
//
//  The quantity input is capped at what is genuinely free (qty minus
//  existing holds), because the whole point of a reservation is that it
//  cannot be double-promised. Existing holds are listed with a release
//  button so a cancelled job frees its tires in one tap.
// ═══════════════════════════════════════════════════════════════════

import { useState, type CSSProperties } from 'react';
import { availableQty, reservedQty } from '@/lib/inventoryReservations';
import type { InventoryItem } from '@/types';

interface Props {
  item: InventoryItem | null;
  onClose: () => void;
  onReserve: (qty: number, label: string) => void;
  onRelease: (reservationId: string) => void;
}

const overlay: CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)', zIndex: 9998,
  display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
};

const panel: CSSProperties = {
  width: '100%', maxWidth: 560, maxHeight: '85vh', background: 'var(--s1)',
  borderRadius: '16px 16px 0 0', border: '1px solid var(--border)',
  display: 'flex', flexDirection: 'column', animation: 'fadeSlideUp .25s ease',
  paddingBottom: 'env(safe-area-inset-bottom)',
};

const inp: CSSProperties = {
  width: '100%', border: '1px solid var(--border)', background: 'var(--s3)',
  color: 'var(--t1)', borderRadius: 'var(--r3)', padding: '12px 14px', outline: 'none', fontSize: 15,
};

const lbl: CSSProperties = {
  fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px',
  color: 'var(--t2)', marginBottom: 6, display: 'block',
};

export function ReserveSheet({ item, onClose, onReserve, onRelease }: Props) {
  const [qty, setQty] = useState('1');
  const [label, setLabel] = useState('');

  if (!item) return null;

  const free = availableQty(item);
  const held = reservedQty(item);
  const n = Number(qty);
  const canReserve = Number.isFinite(n) && n > 0 && n <= free;

  const submit = () => {
    if (!canReserve) return;
    onReserve(n, label);
    setQty('1');
    setLabel('');
  };

  return (
    <div style={overlay} onClick={onClose}>
      <div style={panel} onClick={(e) => e.stopPropagation()}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--t1)', fontFamily: '"IBM Plex Mono",monospace' }}>
              {item.size}
            </div>
            <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 2 }}>
              {item.qty} on hand · {held} held · <strong style={{ color: free > 0 ? 'var(--green)' : 'var(--red)' }}>{free} free</strong>
            </div>
          </div>
          <button className="btn sm" onClick={onClose}>✕</button>
        </div>

        <div style={{ padding: '14px 18px', overflowY: 'auto', flex: 1 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '90px 1fr', gap: 8, marginBottom: 10 }}>
            <div>
              <label style={lbl}>Qty</label>
              <input
                type="number"
                min="1"
                max={free}
                inputMode="numeric"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                style={inp}
              />
            </div>
            <div>
              <label style={lbl}>Held for (optional)</label>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Customer or job"
                style={inp}
                onKeyDown={(e) => e.key === 'Enter' && submit()}
              />
            </div>
          </div>

          <button className="btn primary press-scale" style={{ width: '100%' }} disabled={!canReserve} onClick={submit}>
            {free === 0 ? 'Nothing free to hold' : `Hold ${n > 0 ? n : ''} tire${n === 1 ? '' : 's'}`}
          </button>

          {(item.reservations?.length ?? 0) > 0 && (
            <div style={{ marginTop: 16 }}>
              <div style={{ ...lbl, marginBottom: 8 }}>Current holds</div>
              {item.reservations!.map((r) => (
                <div
                  key={r.id}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: '1px solid var(--border2)' }}
                >
                  <div>
                    <div style={{ fontSize: 13, color: 'var(--t1)', fontWeight: 600 }}>
                      {r.qty} × {r.label || 'held'}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--t3)' }}>{String(r.createdAt).slice(0, 10)}</div>
                  </div>
                  <button className="btn sm" onClick={() => onRelease(r.id)}>Release</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
