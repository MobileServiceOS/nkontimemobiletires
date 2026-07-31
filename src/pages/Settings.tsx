// src/pages/Settings.tsx
// ═══════════════════════════════════════════════════════════════════
//  Business configuration — every number the quoting engine reads.
//
//  Role gating is the organizing principle. A 'tech' device can log jobs
//  and set a final price, but the pricing RULES — service minimums, tier
//  pricing, vehicle add-ons, overhead, and the data export — are hidden.
//  This is a device-level setting, not enforced auth; it exists so the
//  business's cost basis and customer list are not on screen when the
//  phone is handed to someone else.
//
//  Every editable money field uses MoneyInput rather than a raw number
//  input, so a Firestore settings sync landing mid-edit cannot overwrite
//  what is being typed.
// ═══════════════════════════════════════════════════════════════════

import type { CSSProperties } from 'react';
import { MoneyInput } from '@/components/MoneyInput';
import { ExportDataSection } from '@/components/settings/ExportDataSection';
import {
  DEFAULT_INSTALL_FLAT_TIER, DEFAULT_REPLACEMENT_TIER,
  DEFAULT_SERVICE_PRICING, DEFAULT_VEHICLE_PRICING,
} from '@/config/defaults';
import { SERVICE_KEYS, VEHICLE_TYPES } from '@/config/services';
import { uid } from '@/lib/format';
import type { Expense, InventoryItem, Job, QtyTier, Settings as SettingsType, Toast } from '@/types';

interface Props {
  settings: SettingsType;
  setSettings: React.Dispatch<React.SetStateAction<SettingsType>>;
  jobs: Job[];
  inventory: InventoryItem[];
  expenses: Expense[];
  toast?: Toast;
}

const inp: CSSProperties = {
  width: '100%', border: '1px solid var(--border)', background: 'var(--s3)',
  color: 'var(--t1)', borderRadius: 'var(--r3)', padding: '12px 14px', outline: 'none', fontSize: 15,
};

const smallInp: CSSProperties = { ...inp, padding: '8px 10px', fontSize: 14 };

const lbl: CSSProperties = {
  fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px',
  color: 'var(--t2)', marginBottom: 6, display: 'block',
};

const smallLbl: CSSProperties = { ...lbl, fontSize: 10 };

const hint: CSSProperties = { fontSize: 11, color: 'var(--t3)', marginTop: 4, lineHeight: 1.5 };

const helpText: CSSProperties = { fontSize: 12, color: 'var(--t3)', lineHeight: 1.5 };

const WEEK_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function Settings({ settings, setSettings, jobs, inventory, expenses }: Props) {
  const update = <K extends keyof SettingsType>(k: K, v: SettingsType[K]) =>
    setSettings((p) => ({ ...p, [k]: v }));

  const isOwner = (settings.userRole || 'owner') !== 'tech';

  /** Edit one quantity tier without dropping the others. */
  const updateTier = (
    key: 'replacementTier' | 'installFlatTier',
    tierKey: string,
    value: number | '',
    fallback: QtyTier,
  ) => {
    const cur = settings[key] || fallback;
    update(key, { ...cur, [tierKey]: value === '' ? fallback[tierKey] : value } as QtyTier);
  };

  const tierBlock = (
    key: 'replacementTier' | 'installFlatTier',
    fallback: QtyTier,
    idPrefix: string,
  ) => {
    const tier = settings[key] || fallback;
    return (
      <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 8 }}>
          {[1, 2, 3, 4].map((q) => (
            <div key={`${idPrefix}${q}`}>
              <label style={smallLbl}>{q} tire{q > 1 ? 's' : ''} ($)</label>
              <MoneyInput
                value={tier[q] != null ? tier[q] : fallback[q]}
                onCommit={(v) => updateTier(key, String(q), v, fallback)}
                style={smallInp}
              />
            </div>
          ))}
        </div>
        <div>
          <label style={smallLbl}>5+ tires: $4-tire price + this per extra tire ($)</label>
          <MoneyInput
            value={tier.extra != null ? tier.extra : fallback.extra}
            onCommit={(v) => updateTier(key, 'extra', v, fallback)}
            style={smallInp}
          />
        </div>
      </>
    );
  };

  return (
    <div className="screen">
      <div className="page page-enter">

        {/* ── Role ────────────────────────────────────────────────── */}
        <div className="section-label">Account</div>
        <div className="card card-pad stack">
          <div>
            <label style={lbl}>Role on this device</label>
            <div className="chip-row">
              {[{ k: 'owner', l: 'Owner / Admin' }, { k: 'tech', l: 'Technician' }].map((r) => (
                <button
                  key={r.k}
                  type="button"
                  className={`chip${(settings.userRole || 'owner') === r.k ? ' active' : ''}`}
                  onClick={() => update('userRole', r.k as SettingsType['userRole'])}
                >
                  {r.l}
                </button>
              ))}
            </div>
            <div style={hint}>
              {isOwner
                ? 'Owner can edit all pricing rules, tier pricing, vehicle add-ons, and weekly expenses.'
                : 'Technician can log jobs and set a final price, but cannot edit business pricing rules.'}
            </div>
          </div>
        </div>

        {/* ── Business ────────────────────────────────────────────── */}
        <div className="section-label">Business</div>
        <div className="card card-pad stack">
          <div>
            <label style={lbl}>Business name</label>
            <input type="text" value={settings.businessName || ''} onChange={(e) => update('businessName', e.target.value)} style={inp} />
          </div>
          <div>
            <label style={lbl}>Google review URL</label>
            <input
              type="url"
              value={settings.googleReviewUrl || ''}
              onChange={(e) => update('googleReviewUrl', e.target.value)}
              placeholder="https://g.page/r/…"
              style={inp}
            />
            <div style={hint}>Used for the &quot;Send Review&quot; SMS template.</div>
          </div>
          <div>
            <label style={lbl}>Week starts on</label>
            <select
              value={settings.weekStartDay != null ? String(settings.weekStartDay) : '5'}
              onChange={(e) => update('weekStartDay', Number(e.target.value))}
              style={inp}
            >
              {WEEK_DAYS.map((d, i) => <option key={d} value={String(i)}>{d}</option>)}
            </select>
            <div style={hint}>
              Sets the first day of the business week for the Dashboard, History grouping, and Payouts.
            </div>
          </div>
        </div>

        {/* ── Owner ───────────────────────────────────────────────── */}
        <div className="section-label">Owner</div>
        <div className="card card-pad stack">
          <div>
            <label style={lbl}>Owner name</label>
            <input type="text" value={settings.ownerName || ''} onChange={(e) => update('ownerName', e.target.value)} placeholder="Your name" style={inp} />
          </div>
          <div style={{ fontSize: 11, color: 'var(--t3)' }}>
            100% of net profit (after direct costs and weekly fixed expenses) goes to the owner.
          </div>
        </div>

        {/* ── Pricing (owner only) ────────────────────────────────── */}
        {isOwner && (
          <>
            <div className="section-label">Pricing</div>
            <div className="card card-pad stack">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={lbl}>Cost per mile ($)</label>
                  <MoneyInput
                    value={settings.costPerMile != null ? settings.costPerMile : 0.65}
                    onCommit={(v) => update('costPerMile', v === '' ? 0.65 : v)}
                    style={inp}
                  />
                </div>
                <div>
                  <label style={lbl}>Skip threshold ($)</label>
                  <MoneyInput
                    value={settings.skipThreshold != null ? settings.skipThreshold : 70}
                    onCommit={(v) => update('skipThreshold', v === '' ? 70 : v)}
                    style={inp}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={lbl}>Default target profit ($)</label>
                  <MoneyInput
                    value={settings.defaultTargetProfit != null ? settings.defaultTargetProfit : 100}
                    onCommit={(v) => update('defaultTargetProfit', v === '' ? 100 : v)}
                    style={inp}
                  />
                </div>
                <div>
                  <label style={lbl}>Weekly goal ($)</label>
                  <MoneyInput
                    value={settings.weeklyGoal != null ? settings.weeklyGoal : 1200}
                    onCommit={(v) => update('weeklyGoal', v === '' ? 1200 : v)}
                    style={inp}
                  />
                </div>
              </div>
            </div>

            <div className="section-label">Pricing rules per service</div>
            <div className="card card-pad stack">
              <div style={helpText}>
                Toggle services on/off, set base price (the suggested price floor), and minimum profit per job.
              </div>
              {SERVICE_KEYS.map((svc) => {
                const rule = settings.servicePricing?.[svc]
                  || DEFAULT_SERVICE_PRICING[svc]
                  || { enabled: true, basePrice: 90, minProfit: 60 };
                const updRule = (k: string, v: unknown) =>
                  update('servicePricing', {
                    ...(settings.servicePricing || DEFAULT_SERVICE_PRICING),
                    [svc]: { ...rule, [k]: v },
                  });
                return (
                  <div key={svc} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
                      <div style={{ fontWeight: 700, color: 'var(--t1)', fontSize: 14, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {svc}
                      </div>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, color: rule.enabled !== false ? 'var(--green)' : 'var(--t3)', fontWeight: 700 }}>
                        <input type="checkbox" checked={rule.enabled !== false} onChange={(e) => updRule('enabled', e.target.checked)} />
                        {rule.enabled !== false ? 'ON' : 'OFF'}
                      </label>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div>
                        <label style={smallLbl}>Base price ($)</label>
                        <MoneyInput
                          value={rule.basePrice != null ? rule.basePrice : 0}
                          onCommit={(v) => updRule('basePrice', v === '' ? 0 : v)}
                          style={smallInp}
                        />
                      </div>
                      <div>
                        <label style={smallLbl}>Min profit ($)</label>
                        <MoneyInput
                          value={rule.minProfit != null ? rule.minProfit : 0}
                          onCommit={(v) => updRule('minProfit', v === '' ? 0 : v)}
                          style={smallInp}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="section-label">Tier pricing — Tire Replacement (we supply)</div>
            <div className="card card-pad stack">
              <div style={helpText}>Target profit per job by tire quantity. Vehicle add-ons stack on top.</div>
              {tierBlock('replacementTier', DEFAULT_REPLACEMENT_TIER, 'r')}
            </div>

            <div className="section-label">Tier pricing — Tire Installation (customer supplied)</div>
            <div className="card card-pad stack">
              <div style={helpText}>Flat install rates when the customer brings their own tires.</div>
              {tierBlock('installFlatTier', DEFAULT_INSTALL_FLAT_TIER, 'i')}
            </div>

            <div className="section-label">Vehicle profit add-ons</div>
            <div className="card card-pad stack">
              <div style={helpText}>Extra profit added on top of the base/tier price for larger vehicles.</div>
              {VEHICLE_TYPES.map((v) => {
                const vp = settings.vehiclePricing?.[v] || DEFAULT_VEHICLE_PRICING[v] || { addOnProfit: 0 };
                return (
                  <div key={v} style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ fontWeight: 600, color: 'var(--t1)', fontSize: 14 }}>{v}</div>
                    <MoneyInput
                      value={vp.addOnProfit != null ? vp.addOnProfit : 0}
                      onCommit={(nv) => update('vehiclePricing', {
                        ...(settings.vehiclePricing || DEFAULT_VEHICLE_PRICING),
                        [v]: { ...vp, addOnProfit: nv === '' ? 0 : nv },
                      })}
                      style={{ ...smallInp, textAlign: 'right', fontFamily: '"IBM Plex Mono",monospace' }}
                    />
                  </div>
                );
              })}
            </div>
          </>
        )}

        {!isOwner && (
          <div className="card card-pad" style={{ textAlign: 'center', color: 'var(--t3)', fontSize: 13 }}>
            🔒 Pricing rules, tier pricing, and vehicle add-ons are locked for technician accounts.
            Switch to Owner role above to edit.
          </div>
        )}

        {/* ── Recurring overhead ──────────────────────────────────── */}
        <div className="section-label">Recurring fixed expenses</div>
        <div className="card card-pad stack">
          <div style={{ fontSize: 12, color: 'var(--t3)' }}>
            Toggle items off to exclude them from the weekly fixed allocation.
          </div>
          {(settings.expenses || []).map((e) => (
            <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <input
                type="checkbox"
                checked={e.active !== false}
                onChange={(ev) => update('expenses', (settings.expenses || []).map((x) => (x.id === e.id ? { ...x, active: ev.target.checked } : x)))}
              />
              <input
                type="text"
                value={e.name}
                onChange={(ev) => update('expenses', (settings.expenses || []).map((x) => (x.id === e.id ? { ...x, name: ev.target.value } : x)))}
                style={{ ...inp, padding: '6px 8px', flex: 1 }}
              />
              <MoneyInput
                value={e.amount}
                onCommit={(v) => update('expenses', (settings.expenses || []).map((x) => (x.id === e.id ? { ...x, amount: v === '' ? 0 : v } : x)))}
                style={{ ...inp, padding: '6px 8px', width: 90, textAlign: 'right', fontFamily: '"IBM Plex Mono",monospace' }}
              />
            </div>
          ))}
          <button
            className="btn sm"
            onClick={() => update('expenses', [...(settings.expenses || []), { id: uid(), name: 'New expense', amount: 0, active: true }])}
          >
            + Add fixed expense
          </button>
        </div>

        {/* ── Data export (owner only) ────────────────────────────── */}
        <ExportDataSection
          jobs={jobs}
          inventory={inventory}
          expenses={expenses}
          settings={settings}
          canViewFinancials={isOwner}
        />

        <div style={{ textAlign: 'center', fontSize: 11, color: 'var(--t3)', padding: '20px 0', fontFamily: '"IBM Plex Mono",monospace' }}>
          N &amp; K On Time v11 · Firebase Sync
        </div>
      </div>
    </div>
  );
}
