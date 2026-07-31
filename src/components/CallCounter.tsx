// src/components/CallCounter.tsx
// ═══════════════════════════════════════════════════════════════════
//  Today's inbound calls, tapped in by hand.
//
//  Paired with the day's booked jobs it gives a close rate — the number
//  that tells the operator whether a slow day is a lead problem or a
//  conversion problem. The count is per-date in localStorage and never
//  syncs: it is a scratch tally for today, not business history.
//
//  The `nk-calls-updated` window event lets anything else on the page
//  bump the count and have this widget pick it up and flash.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useState } from 'react';
import { TODAY } from '@/lib/format';
import { KEYS, load, persist } from '@/lib/storage';

export function CallCounter({ jobsToday }: { jobsToday: number }) {
  const today = TODAY();
  const [calls, setCalls] = useState<number>(() => Number(load<Record<string, number>>(KEYS.calls, {})[today] || 0));
  const [autoFlash, setAutoFlash] = useState(false);

  useEffect(() => {
    const handler = () => {
      const next = Number(load<Record<string, number>>(KEYS.calls, {})[today] || 0);
      setCalls((prev) => {
        if (next > prev) {
          setAutoFlash(true);
          setTimeout(() => setAutoFlash(false), 700);
        }
        return next;
      });
    };
    window.addEventListener('nk-calls-updated', handler);
    return () => window.removeEventListener('nk-calls-updated', handler);
  }, [today]);

  const update = (delta: number) => {
    const next = Math.max(0, calls + delta);
    setCalls(next);
    const data = load<Record<string, number>>(KEYS.calls, {});
    data[today] = next;
    persist(KEYS.calls, data);
  };

  const showRate = calls > 0 ? Math.round((jobsToday / calls) * 100) : 0;

  return (
    <div className="card card-anim" style={{ marginBottom: 14, padding: '12px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1.4px', color: 'var(--t3)' }}>
            Today&apos;s Calls
          </div>
          <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 2, fontFamily: '"IBM Plex Mono",monospace' }}>
            {calls} call{calls === 1 ? '' : 's'} · {jobsToday} booked{calls > 0 ? ` · ${showRate}% show` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className="press-scale"
            onClick={() => update(-1)}
            disabled={calls === 0}
            style={{
              width: 34, height: 34, borderRadius: 8, border: '1px solid var(--border)',
              background: 'var(--card)', color: calls === 0 ? 'var(--t3)' : 'var(--t1)',
              fontSize: 16, fontWeight: 700,
              cursor: calls === 0 ? 'default' : 'pointer', opacity: calls === 0 ? 0.4 : 1,
            }}
          >
            −
          </button>
          <div
            style={{
              minWidth: 32, textAlign: 'center', fontFamily: '"IBM Plex Mono",monospace',
              fontSize: 18, fontWeight: 800,
              color: autoFlash ? 'var(--green)' : 'var(--t1)',
              transform: autoFlash ? 'scale(1.15)' : 'scale(1)',
              transition: 'all .25s cubic-bezier(.34,1.56,.64,1)',
            }}
          >
            {calls}
          </div>
          <button
            className="press-scale"
            onClick={() => update(1)}
            style={{
              width: 34, height: 34, borderRadius: 8, border: '1px solid var(--blue)',
              background: 'var(--blue)', color: '#fff', fontSize: 16, fontWeight: 700, cursor: 'pointer',
            }}
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}
