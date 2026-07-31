// src/components/customers/CustomerLookupCard.tsx
// ═══════════════════════════════════════════════════════════════════
//  Returning-customer card on the job form. Ported from MSOS.
//
//  The moment a full phone number is typed, this says whether the person
//  on the other end has been serviced before — how many times, what they
//  usually drive, what size they take, and anything the operator wrote
//  down last time (gate code, wheel-lock key, TPMS quirk).
//
//  "Use their details" fills the form from history rather than doing it
//  automatically: the operator may be at a different address on a
//  different vehicle, and silently overwriting what they just typed is
//  worse than one tap.
// ═══════════════════════════════════════════════════════════════════

import { money } from '@/lib/format';
import type { Customer } from '@/types';

interface Props {
  customer: Customer | null;
  onApply: (c: Customer) => void;
  onOpenProfile: (id: string) => void;
}

const TIER_COLOR: Record<string, string> = {
  Platinum: '#a855f7',
  Gold: 'var(--gold)',
  Standard: 'var(--t3)',
};

export function CustomerLookupCard({ customer, onApply, onOpenProfile }: Props) {
  if (!customer) return null;

  const c = customer;
  const quickNotes = [
    c.gateCode && `Gate ${c.gateCode}`,
    c.apartmentNumber && `Apt ${c.apartmentNumber}`,
    c.wheelLockKeyLocation && `Lock key: ${c.wheelLockKeyLocation}`,
    c.tpmsNotes && `TPMS: ${c.tpmsNotes}`,
  ].filter(Boolean) as string[];

  return (
    <div
      className="card-anim"
      style={{
        background: 'linear-gradient(135deg,rgba(79,142,247,.12),rgba(79,142,247,.04))',
        border: '1px solid rgba(79,142,247,.3)',
        borderRadius: 'var(--r2)', padding: '12px 14px', marginTop: 8,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--blue)', textTransform: 'uppercase', letterSpacing: '.8px' }}>
            ↻ Returning customer
          </div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--t1)', marginTop: 3 }}>
            {c.name}
            {c.vipTier !== 'Standard' && (
              <span style={{ fontSize: 10, fontWeight: 800, color: TIER_COLOR[c.vipTier], marginLeft: 8, letterSpacing: '.5px' }}>
                {c.vipTier.toUpperCase()}
              </span>
            )}
          </div>
          <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 3, fontFamily: '"IBM Plex Mono",monospace' }}>
            {c.jobCount} job{c.jobCount === 1 ? '' : 's'} · {money(c.lifetimeRevenue)} lifetime
            {Number.isFinite(c.daysSinceLastJob) ? ` · last ${c.daysSinceLastJob}d ago` : ''}
          </div>
        </div>
        <button className="btn sm" onClick={() => onOpenProfile(c.id)}>Profile →</button>
      </div>

      {(c.usualVehicleType || c.vehicleMakeModel || c.usualTireSize || c.preferredPaymentMethod) && (
        <div style={{ fontSize: 11, color: 'var(--t2)', marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {(c.vehicleMakeModel || c.usualVehicleType) && <span>🚗 {c.vehicleMakeModel || c.usualVehicleType}</span>}
          {c.usualTireSize && <span style={{ fontFamily: '"IBM Plex Mono",monospace' }}>🛞 {c.usualTireSize}</span>}
          {c.preferredPaymentMethod && <span>💳 {c.preferredPaymentMethod}</span>}
        </div>
      )}

      {quickNotes.length > 0 && (
        <div
          style={{
            fontSize: 11, color: 'var(--t2)', marginTop: 8, padding: '7px 9px',
            background: 'rgba(255,255,255,.04)', borderRadius: 7, lineHeight: 1.5,
          }}
        >
          {quickNotes.join(' · ')}
        </div>
      )}

      {c.note && (
        <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 6, fontStyle: 'italic' }}>
          &ldquo;{c.note}&rdquo;
        </div>
      )}

      <button className="btn sm press-scale" style={{ width: '100%', marginTop: 10 }} onClick={() => onApply(c)}>
        Use their details
      </button>
    </div>
  );
}
