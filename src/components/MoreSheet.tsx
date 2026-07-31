// src/components/MoreSheet.tsx
// ═══════════════════════════════════════════════════════════════════
//  Secondary destinations, behind the "More" nav button.
//
//  Ported from Mobile Service OS. The bottom nav holds six columns; past
//  that, tap targets fall under the 44pt minimum on a small phone. The
//  six that stay are the ones used mid-job — home, history, log, stock,
//  customers. Everything reviewed at the end of the day or week lives
//  here.
// ═══════════════════════════════════════════════════════════════════

import type { TabId } from '@/types';

interface Props {
  onClose: () => void;
  onPick: (t: TabId) => void;
  /** Financial screens are hidden for the technician role. */
  showFinancials: boolean;
}

interface Item {
  id: TabId;
  label: string;
  icon: string;
  hint: string;
  visible: boolean;
}

export function MoreSheet({ onClose, onPick, showFinancials }: Props) {
  const items: Item[] = [
    { id: 'insights', label: 'Insights', icon: '📈', hint: 'Trends, margins and cash flow', visible: showFinancials },
    { id: 'expenses', label: 'Expenses', icon: '💵', hint: 'One-off spending', visible: showFinancials },
    { id: 'payouts', label: 'Payouts', icon: '💰', hint: 'Weekly take-home after overhead', visible: showFinancials },
    { id: 'settings', label: 'Settings', icon: '⚙️', hint: 'Pricing rules, business, data export', visible: true },
  ];

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)', zIndex: 9997,
        display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="More"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 560, background: 'var(--s1)',
          borderRadius: '16px 16px 0 0', border: '1px solid var(--border)',
          animation: 'fadeSlideUp .22s ease',
          paddingBottom: 'calc(12px + env(safe-area-inset-bottom))',
        }}
      >
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--t1)' }}>More</div>
          <button className="btn sm" onClick={onClose}>✕</button>
        </div>

        <div style={{ padding: '6px 8px' }}>
          {items.filter((i) => i.visible).map((i) => (
            <button
              key={i.id}
              type="button"
              onClick={() => { onPick(i.id); onClose(); }}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 13,
                background: 'transparent', border: 'none', cursor: 'pointer',
                padding: '13px 12px', textAlign: 'left', color: 'var(--t1)',
                borderRadius: 10,
              }}
            >
              <span style={{ fontSize: 21, width: 28, textAlign: 'center' }}>{i.icon}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 700 }}>{i.label}</span>
                <span style={{ display: 'block', fontSize: 11, color: 'var(--t3)', marginTop: 1 }}>{i.hint}</span>
              </span>
              <span style={{ color: 'var(--t3)', fontSize: 16 }}>›</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
