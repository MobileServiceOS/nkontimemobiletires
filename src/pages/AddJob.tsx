// src/pages/AddJob.tsx
// ═══════════════════════════════════════════════════════════════════
//  Log a job.
//
//  Pricing sits at the TOP, above the customer and location fields, so
//  the quote is visible without scrolling — this screen is used standing
//  next to a car with the customer waiting for a number.
//
//  Tire fields only appear for services that involve tires. Saving with
//  tireSource = Inventory plans and records the stock draw-down on the
//  job itself, which is what makes deleting the job able to give the
//  tires back (see lib/inventoryPlan).
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { CityInput } from '@/components/CityInput';
import { CustomerLookupCard } from '@/components/customers/CustomerLookupCard';
import { QuickQuote, type PriceMode } from '@/components/QuickQuote';
import { lookupCustomerByPhone } from '@/lib/customers';
import { DEFAULT_INSTALL_FLAT_TIER, EMPTY_JOB } from '@/config/defaults';
import {
  FLAGS, PAYMENT_OPTIONS, SERVICE_OPTIONS, SOURCE_QUICK, STATUS_OPTIONS, VEHICLE_TYPES,
} from '@/config/services';
import { NOW_HHMM, TODAY, haptic, money, uid } from '@/lib/format';
import { planInventoryDeduction } from '@/lib/inventoryPlan';
import { calculateJobPricing, isCustomerSuppliedInstall, isTireMaterialService } from '@/lib/pricing';
import { sanitizeJob } from '@/lib/sanitize';
import { normalizeTireSize } from '@/lib/tireSize';
import type { Customer, InventoryItem, Job, JobForm, Settings, Toast } from '@/types';

interface Props {
  form: JobForm;
  setForm: React.Dispatch<React.SetStateAction<JobForm>>;
  onSave: (job: Job) => void;
  settings: Settings;
  recentSizes: string[];
  inventory: InventoryItem[];
  customers: Customer[];
  onOpenCustomer: (id: string) => void;
  toast?: Toast;
}

const inp: CSSProperties = {
  width: '100%', border: '1px solid var(--border)', background: 'var(--s3)',
  color: 'var(--t1)', borderRadius: 'var(--r3)', padding: '12px 14px',
  outline: 'none', fontSize: 15,
};

const lbl: CSSProperties = {
  fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px',
  color: 'var(--t2)', marginBottom: 6, display: 'block',
};

const TIRE_SOURCES = ['Inventory', 'Bought for this job', 'Customer supplied'] as const;

export function AddJob({
  form, setForm, onSave, settings, recentSizes, inventory, customers, onOpenCustomer, toast,
}: Props) {
  const [priceMode, setPriceMode] = useState<PriceMode>('suggested');
  const change = (k: string, v: unknown) => setForm((p) => ({ ...p, [k]: v }));
  const calc = calculateJobPricing(form, settings);

  // Matches only on a complete, valid number — a partial one would flash
  // an unrelated customer's details mid-type.
  const knownCustomer = useMemo(
    () => lookupCustomerByPhone(customers, String(form.customerPhone || '')),
    [customers, form.customerPhone],
  );

  /** Fill the form from history. Explicit, never automatic — the same
   *  customer may be at a different address on a different vehicle. */
  const applyCustomer = (c: Customer) => {
    setForm((p) => ({
      ...p,
      customerName: c.name,
      area: c.usualCity || p.area,
      tireSize: p.tireSize || c.usualTireSize || '',
      vehicleType: c.usualVehicleType || p.vehicleType,
      payment: c.preferredPaymentMethod || p.payment,
    }));
    toast?.(`Filled from ${c.name}'s history`, 'ok');
  };

  const finalPrice =
    priceMode === 'custom' ? Number(form.revenue || 0)
      : priceMode === 'premium' ? calc.premiumPrice
        : calc.suggestedPrice;

  const handleSave = () => {
    if (!form.service) { toast?.('Pick a service first', 'err'); return; }
    if (!finalPrice || finalPrice <= 0) { toast?.('Set a price', 'err'); return; }

    const job = sanitizeJob({
      ...form,
      id: form.id || uid(),
      revenue: finalPrice,
      date: form.date || TODAY(),
      // Stamp the time if the operator did not — a job with no time cannot
      // be ordered against the others logged the same day.
      startTime: form.startTime || NOW_HHMM(),
    });

    if (isTireMaterialService(job.service) && job.tireSource === 'Inventory' && job.tireSize) {
      const plan = planInventoryDeduction(inventory, job.tireSize, Number(job.qty || 1), job.inventoryItemId);
      if (plan) {
        job.inventoryDeductions = plan.plan;
        job.inventoryShortfall = plan.shortfall;
        job.inventoryDeducted = true;
      }
    }

    onSave(job);
    setForm(EMPTY_JOB());
    setPriceMode('suggested');
    haptic(15);
    toast?.('Job saved', 'ok');
  };

  // Keep the revenue field in step with the chosen mode as costs change.
  // Custom is excluded on purpose — it holds whatever was typed.
  useEffect(() => {
    if (priceMode === 'suggested') change('revenue', calc.suggestedPrice);
    else if (priceMode === 'premium') change('revenue', calc.premiumPrice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [priceMode, form.service, form.qty, form.miles, form.tireCost, form.miscCost, form.tireSource, form.vehicleType]);

  const stockNote = () => {
    const norm = normalizeTireSize(form.tireSize);
    const matches = Array.isArray(inventory)
      ? inventory.filter((i) => normalizeTireSize(i.size) === norm && Number(i.qty || 0) > 0)
      : [];
    const totalAvail = matches.reduce((t, i) => t + Number(i.qty || 0), 0);

    if (matches.length === 0) {
      return (
        <div style={{ padding: '8px 12px', background: 'rgba(239,68,68,.08)', border: '1px solid rgba(239,68,68,.3)', borderRadius: 8, fontSize: 12, color: 'var(--t2)', marginTop: 8 }}>
          ⚠ Out of stock for {form.tireSize}. Will use outside-sourced.
        </div>
      );
    }
    return (
      <div style={{ padding: '8px 12px', background: 'rgba(34,197,94,.08)', border: '1px solid rgba(34,197,94,.3)', borderRadius: 8, fontSize: 12, color: 'var(--t2)', marginTop: 8 }}>
        ✓ {totalAvail} in stock
        {matches[0].brand ? ` · ${matches[0].brand}` : ''}
        {matches[0].cost ? ` · $${matches[0].cost} each` : ''}
      </div>
    );
  };

  return (
    <div className="screen">
      <div className="page page-enter">
        <div className="section-label">Log a Job</div>

        {/* 1. Pricing — first, so it is visible without scrolling */}
        <QuickQuote
          form={form}
          settings={settings}
          priceMode={priceMode}
          setPriceMode={setPriceMode}
          onApply={(v) => change('revenue', v)}
          onFormChange={change}
        />

        {/* 2. Service */}
        <div className="card card-pad stack" style={{ marginTop: 12 }}>
          <div>
            <label style={lbl}>Service</label>
            <select value={form.service || ''} onChange={(e) => change('service', e.target.value)} style={inp}>
              {SERVICE_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label style={lbl}>Vehicle</label>
            <div className="chip-row">
              {VEHICLE_TYPES.map((v) => (
                <button key={v} type="button" className={`chip${form.vehicleType === v ? ' active' : ''}`} onClick={() => change('vehicleType', v)}>
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label style={lbl}>Date / Start time</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <input type="date" value={form.date || ''} onChange={(e) => change('date', e.target.value)} style={inp} />
              <input type="time" value={form.startTime || ''} onChange={(e) => change('startTime', e.target.value)} style={inp} />
            </div>
          </div>
        </div>

        {/* 3. Customer */}
        <div className="card card-pad stack">
          <div>
            <label style={lbl}>Customer name (optional)</label>
            <input type="text" value={form.customerName || ''} onChange={(e) => change('customerName', e.target.value)} style={inp} />
          </div>
          <div>
            <label style={lbl}>Customer phone (optional)</label>
            <input type="tel" inputMode="tel" value={form.customerPhone || ''} onChange={(e) => change('customerPhone', e.target.value)} style={inp} />
            <CustomerLookupCard customer={knownCustomer} onApply={applyCustomer} onOpenProfile={onOpenCustomer} />
          </div>
          <div>
            <label style={lbl}>Source</label>
            <div className="chip-row">
              {SOURCE_QUICK.map((s) => (
                <button key={s.label} type="button" className={`chip${form.source === s.label ? ' active' : ''}`} onClick={() => change('source', s.label)}>
                  {s.icon} {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Location */}
        <div className="card card-pad stack">
          <div>
            <label style={lbl}>Service area</label>
            <CityInput value={form.area || ''} onChange={(v) => change('area', v)} />
          </div>
        </div>

        {/* 5. Tires — only for services that involve them */}
        {isTireMaterialService(form.service) && (
          <div className="card card-pad stack">
            <div>
              <label style={lbl}>Tire size</label>
              <input
                type="text"
                placeholder="e.g. 225/65R17"
                value={form.tireSize || ''}
                onChange={(e) => change('tireSize', e.target.value)}
                style={inp}
              />
              {recentSizes && recentSizes.length > 0 && (
                <div className="chip-row" style={{ marginTop: 8 }}>
                  {recentSizes.slice(0, 8).map((s) => (
                    <button key={s} type="button" className={`chip sm${form.tireSize === s ? ' active' : ''}`} onClick={() => change('tireSize', s)}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label style={lbl}>Tire source</label>
              <div className="chip-row">
                {TIRE_SOURCES.map((t) => (
                  <button key={t} type="button" className={`chip${form.tireSource === t ? ' active' : ''}`} onClick={() => change('tireSource', t)}>
                    {t}
                  </button>
                ))}
              </div>
              {form.tireSource === 'Inventory' && form.tireSize && stockNote()}
            </div>

            {form.tireSource === 'Customer supplied' && isCustomerSuppliedInstall(form) && (() => {
              const t = settings.installFlatTier || DEFAULT_INSTALL_FLAT_TIER;
              return (
                <div style={{ padding: '10px 12px', background: 'rgba(251,146,60,.08)', border: '1px solid rgba(251,146,60,.3)', borderRadius: 8, fontSize: 12, color: 'var(--t2)' }}>
                  ⚠ Customer-supplied install: flat-rate pricing (1 tire {money(t[1])}, 2 = {money(t[2])}, 3 = {money(t[3])}, 4 = {money(t[4])}).
                </div>
              );
            })()}
          </div>
        )}

        {/* 6. Payment */}
        <div className="card card-pad stack">
          <div>
            <label style={lbl}>Status</label>
            <select value={form.status || 'Completed'} onChange={(e) => change('status', e.target.value)} style={inp}>
              {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
          </div>
          <div>
            <label style={lbl}>Payment method</label>
            <div className="chip-row">
              {PAYMENT_OPTIONS.map((p) => (
                <button key={p.label} type="button" className={`chip${form.payment === p.label ? ' active' : ''}`} onClick={() => change('payment', p.label)}>
                  {p.icon} {p.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label style={lbl}>Flags</label>
            <div className="chip-row">
              {FLAGS.map(([k, label]) => (
                <button key={k} type="button" className={`chip${form[k] ? ' active' : ''}`} onClick={() => change(k, !form[k])}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 7. Notes */}
        <div className="card card-pad stack">
          <div>
            <label style={lbl}>Note (prefix with [c] to show on invoice)</label>
            <textarea
              rows={2}
              value={form.note || ''}
              onChange={(e) => change('note', e.target.value)}
              style={{ ...inp, resize: 'vertical', minHeight: 60 }}
            />
          </div>
        </div>

        <button
          className="btn primary press-scale"
          style={{ marginTop: 8, width: '100%', fontSize: 16, padding: 16 }}
          onClick={handleSave}
        >
          Save Job · {money(finalPrice)}
        </button>
      </div>
    </div>
  );
}
