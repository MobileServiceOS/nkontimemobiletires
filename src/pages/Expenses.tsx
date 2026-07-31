// src/pages/Expenses.tsx
// ═══════════════════════════════════════════════════════════════════
//  One-off spending — a tire restock, fuel, a replaced tool.
//
//  Distinct from the RECURRING fixed expenses in Settings: those are
//  monthly overhead spread across every week's payout, while these are
//  discrete purchases with a date. Mixing them would double-count the
//  van insurance every time it was paid.
// ═══════════════════════════════════════════════════════════════════

import { useState, type CSSProperties } from 'react';
import { TODAY, haptic, money, uid } from '@/lib/format';
import type { Expense, Toast } from '@/types';

interface Props {
  expenses: Expense[];
  setExpenses: React.Dispatch<React.SetStateAction<Expense[]>>;
  toast?: Toast;
}

const inp: CSSProperties = {
  width: '100%', border: '1px solid var(--border)', background: 'var(--s3)',
  color: 'var(--t1)', borderRadius: 'var(--r3)', padding: '12px 14px', outline: 'none', fontSize: 15,
};

const lbl: CSSProperties = {
  fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px',
  color: 'var(--t2)', marginBottom: 6, display: 'block',
};

export function Expenses({ expenses, setExpenses, toast }: Props) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(TODAY());

  const total = expenses.reduce((t, e) => t + Number(e.amount || 0), 0);

  const add = () => {
    if (!name.trim() || !Number(amount)) { toast?.('Name and amount required', 'err'); return; }
    setExpenses((prev) => [...prev, { id: uid(), name: name.trim(), amount: Number(amount), date: date || TODAY() }]);
    setName('');
    setAmount('');
    setDate(TODAY());
    haptic(10);
    toast?.('Expense added', 'ok');
  };

  const del = (id: string) => setExpenses((prev) => prev.filter((e) => e.id !== id));

  return (
    <div className="screen">
      <div className="page page-enter">
        <div className="section-label">Expenses</div>

        <div className="card card-pad stack">
          <div>
            <label style={lbl}>Description</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Tire restock, fuel, supplies"
              style={inp}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label style={lbl}>Amount</label>
              <input type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" style={inp} />
            </div>
            <div>
              <label style={lbl}>Date</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inp} />
            </div>
          </div>
          <button className="btn primary press-scale" onClick={add}>+ Add Expense</button>
        </div>

        <div className="card card-pad stack">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={{ fontWeight: 700, color: 'var(--t1)' }}>Recent Expenses</div>
            <div style={{ fontFamily: '"IBM Plex Mono",monospace', fontWeight: 700, color: 'var(--t1)' }}>{money(total)}</div>
          </div>

          {expenses.length === 0 ? (
            <div style={{ color: 'var(--t3)', fontSize: 13, textAlign: 'center', padding: '20px 0' }}>
              No expenses logged yet.
            </div>
          ) : (
            // Newest first — the reverse of insertion order.
            expenses.slice().reverse().map((e) => (
              <div
                key={e.id}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}
              >
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--t1)' }}>{e.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--t3)' }}>{e.date || ''}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ fontFamily: '"IBM Plex Mono",monospace', fontWeight: 700, color: 'var(--t1)' }}>{money(e.amount)}</div>
                  <button className="btn sm danger" onClick={() => del(e.id)}>🗑</button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
