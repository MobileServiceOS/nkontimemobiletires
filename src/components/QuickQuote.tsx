// src/components/QuickQuote.tsx
// ═══════════════════════════════════════════════════════════════════
//  The pricing panel — cost inputs in, a defensible number out.
//
//  Three modes: Suggested (what the rules say), Premium (+$20, rounded to
//  $5, for when the customer is clearly in a bind), and Custom (whatever
//  was negotiated). Custom is not a bypass — profit is recomputed live
//  against direct cost, so an underpriced job says so BEFORE it is saved,
//  which is the only moment the operator can still do something about it.
//
//  It stays collapsed until there is something to price. An empty form
//  showing "$0 · Low margin" trains people to ignore the panel.
// ═══════════════════════════════════════════════════════════════════

import { useRef, type CSSProperties } from 'react';
import { money, r2 } from '@/lib/format';
import {
  calculateJobPricing, isCustomerSuppliedInstall, isWeSupplyTireJob,
} from '@/lib/pricing';
import type { DecisionType, QuotableJob, Settings } from '@/types';

export type PriceMode = 'suggested' | 'premium' | 'custom';

interface Props {
  form: QuotableJob;
  settings: Partial<Settings>;
  onApply: (price: string) => void;
  onFormChange: (key: string, value: string) => void;
  priceMode: PriceMode;
  setPriceMode?: (m: PriceMode) => void;
}

const inpSt: CSSProperties = {
  background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.18)',
  borderRadius: 8, padding: '8px 10px', color: '#fff', fontSize: 15, outline: 'none',
  width: '100%', fontFamily: '"IBM Plex Mono",monospace', fontWeight: 600, textAlign: 'center',
};

const lbl: CSSProperties = {
  fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.6px',
  color: 'var(--t2)', marginBottom: 5, textAlign: 'center',
};

const statLabel: CSSProperties = {
  fontSize: 10, color: 'var(--t3)', fontWeight: 700,
  textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 2,
};

const statValue: CSSProperties = {
  fontFamily: '"IBM Plex Mono",monospace', fontSize: 15, fontWeight: 700,
};

export function QuickQuote({ form, settings, onApply, onFormChange, priceMode, setPriceMode }: Props) {
  const customRef = useRef<HTMLInputElement>(null);

  // Tier-priced jobs have a price the moment a service and qty are known,
  // even with every cost field blank — so they never show the empty state.
  const isTierPriced = isCustomerSuppliedInstall(form) || isWeSupplyTireJob(form);
  const hasInputs =
    isTierPriced ||
    Number(form.miles || 0) > 0 ||
    Number(form.tireCost || 0) > 0 ||
    Number(form.miscCost || 0) > 0;

  const calc = calculateJobPricing(form, settings);
  const {
    directCost, suggestedPrice: suggested, premiumPrice, urgencyPremium: prem,
    travelCost, tireCost, miscCost, distanceAdj, vehicleAdd, targetProfit,
    decisionLabel, decisionType,
  } = calc;

  const skip = Number(settings.skipThreshold || 70);
  const dispPrice =
    priceMode === 'custom' ? Number(form.revenue || 0)
      : priceMode === 'premium' ? premiumPrice
        : suggested;
  const profit = r2(dispPrice - directCost);

  // In custom mode the verdict tracks what was actually typed, including
  // an outright loss — the one case the rule-based labels cannot produce.
  const liveDec: { label: string; type: DecisionType } =
    priceMode === 'custom' && Number(form.revenue || 0) > 0
      ? profit < 0
        ? { label: `⚠ Loss — you'd lose ${money(Math.abs(profit))}`, type: 'loss' }
        : profit < skip
          ? { label: 'Low margin — increase price', type: 'low' }
          : profit >= skip + 40
            ? { label: 'Strong profit — take it', type: 'strong' }
            : { label: 'Take it', type: 'take' }
      : { label: decisionLabel, type: decisionType };

  const badgeCls =
    liveDec.type === 'loss' || liveDec.type === 'low' || liveDec.type === 'missing' ? 'low' : 'take';

  const handleMode = (mode: PriceMode, price: number | '') => {
    setPriceMode?.(mode);
    onApply(price === '' ? '' : String(price));
    if (mode === 'custom') setTimeout(() => customRef.current?.focus(), 80);
  };

  const numField = (label: string, key: string, min: string, mode: 'decimal' | 'numeric', ph: string) => (
    <div>
      <div style={lbl}>{label}</div>
      <input
        type="number"
        min={min}
        inputMode={mode}
        placeholder={ph}
        value={(form as Record<string, unknown>)[key] as string | number ?? ''}
        onChange={(e) => onFormChange(key, e.target.value)}
        style={inpSt}
      />
    </div>
  );

  return (
    <div className="quote-box card-anim">
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 8, marginBottom: 14 }}>
        {numField('Miles', 'miles', '0', 'decimal', '0')}
        {numField('Tire $', 'tireCost', '0', 'decimal', '0')}
        {numField('Misc $', 'miscCost', '0', 'decimal', '0')}
        {numField('Qty', 'qty', '1', 'numeric', '1')}
      </div>

      {!hasInputs ? (
        <div style={{ textAlign: 'center', padding: '8px 0' }}>
          <div style={{ fontSize: 13, color: 'var(--t2)', fontWeight: 600 }}>Enter job details above</div>
          <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 4 }}>
            Miles · Tire cost · Misc → auto-calculates
          </div>
        </div>
      ) : (
        <div>
          <div className="qq-suggested">
            <div className="qq-suggested-label">
              {priceMode === 'custom' ? 'Custom Price' : priceMode === 'premium' ? 'Premium Price' : 'Suggested Price'}
            </div>
            <div className="qq-suggested-price">{money(dispPrice)}</div>

            <div style={{ display: 'flex', justifyContent: 'center', gap: 16, marginTop: 8, marginBottom: 8 }}>
              <div style={{ textAlign: 'center' }}>
                <div style={statLabel}>Cost</div>
                <div style={{ ...statValue, color: 'var(--t2)' }}>{money(directCost)}</div>
              </div>
              <div style={{ width: 1, background: 'var(--border)' }} />
              <div style={{ textAlign: 'center' }}>
                <div style={statLabel}>Profit</div>
                <div style={{ ...statValue, color: profit >= skip ? '#4ade80' : '#ef4444' }}>{money(profit)}</div>
              </div>
              {prem > 0 && (
                <>
                  <div style={{ width: 1, background: 'var(--border)' }} />
                  <div style={{ textAlign: 'center' }}>
                    <div style={statLabel}>Premium</div>
                    <div style={{ ...statValue, color: '#fb923c' }}>+{money(prem)}</div>
                  </div>
                </>
              )}
            </div>

            {/* The arithmetic, spelled out — so a price can be justified to a
                customer on the spot instead of appearing from nowhere. */}
            {priceMode !== 'custom' && (
              <div
                style={{
                  fontSize: 10, color: 'var(--t3)', textAlign: 'center', marginBottom: 8,
                  fontFamily: '"IBM Plex Mono",monospace', letterSpacing: '.2px',
                }}
              >
                {`Target ${money(targetProfit - vehicleAdd)}`}
                {travelCost > 0 ? ` + Travel ${money(travelCost)}` : ''}
                {tireCost > 0 ? ` + Tire ${money(tireCost)}` : ''}
                {miscCost > 0 ? ` + Misc ${money(miscCost)}` : ''}
                {vehicleAdd > 0 ? ` + Vehicle ${money(vehicleAdd)}` : ''}
                {distanceAdj > 0 ? ` + Distance ${money(distanceAdj)}` : ''}
                {prem - distanceAdj > 0 ? ` + Urgency ${money(prem - distanceAdj)}` : ''}
              </div>
            )}

            <span className={`qq-dec-badge ${badgeCls}`}>{liveDec.label}</span>
          </div>

          <div className="qq-apply-row">
            <button
              className={`qq-apply-btn suggested press-scale${priceMode === 'suggested' ? ' active-sel' : ''}`}
              onClick={() => handleMode('suggested', suggested)}
            >
              {priceMode === 'suggested' ? '✓ ' : ''}{money(suggested)}
              <br />
              <span style={{ fontSize: 10, opacity: 0.8 }}>Suggested</span>
            </button>
            <button
              className={`qq-apply-btn premium press-scale${priceMode === 'premium' ? ' active-sel' : ''}`}
              onClick={() => handleMode('premium', premiumPrice)}
            >
              {priceMode === 'premium' ? '✓ ' : ''}{money(premiumPrice)}
              <br />
              <span style={{ fontSize: 10, opacity: 0.8 }}>Premium</span>
            </button>
            <button
              className={`qq-apply-btn custom press-scale${priceMode === 'custom' ? ' active-sel' : ''}`}
              onClick={() => handleMode('custom', '')}
            >
              {priceMode === 'custom' ? '✓ ' : ''}Custom
              <br />
              <span style={{ fontSize: 10, opacity: 0.8 }}>Enter →</span>
            </button>
          </div>

          {priceMode === 'custom' && (
            <div style={{ padding: '10px 10px 4px' }}>
              <div
                style={{
                  fontSize: 9, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.6px',
                  color: 'var(--t2)', marginBottom: 6, textAlign: 'center',
                }}
              >
                Custom Price ($)
              </div>
              <input
                ref={customRef}
                type="number"
                min="0"
                inputMode="decimal"
                placeholder="0.00"
                value={form.revenue ?? ''}
                onChange={(e) => onFormChange('revenue', e.target.value)}
                style={{
                  background: 'rgba(255,255,255,.12)', border: '2px solid rgba(255,255,255,.3)',
                  borderRadius: 10, padding: 12, color: '#fff', fontSize: 22, outline: 'none',
                  width: '100%', fontFamily: '"IBM Plex Mono",monospace', fontWeight: 700, textAlign: 'center',
                }}
              />
              <div style={{ fontSize: 10, color: 'var(--t3)', textAlign: 'center', marginTop: 5 }}>
                Profit: {money(r2(Number(form.revenue || 0) - directCost))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
