// src/pages/Inventory.tsx
// ═══════════════════════════════════════════════════════════════════
//  Stock on the van, grouped by rim diameter.
//
//  Rim grouping is not cosmetic: it is how tires are physically stacked
//  and how an operator searches for one. R17s sit together, so the list
//  does too.
//
//  Deleting is two-stage. On a row with stock, the trash button sets qty
//  to 0 (out of stock) and keeps the row; a second press on the now-empty
//  row removes it. A single tap cannot destroy a size's history, and a
//  size at zero stays visible so it can be restocked instead of retyped.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { BulkUploadModal } from '@/components/BulkUploadModal';
import { haptic, money, uid } from '@/lib/format';
import { invDedupeKey } from '@/lib/inventoryBulk';
import { sanitizeInvItem } from '@/lib/sanitize';
import { load, persist } from '@/lib/storage';
import { normalizeTireSize, rimOf } from '@/lib/tireSize';
import type { InventoryItem, Toast } from '@/types';

interface Props {
  inventory: InventoryItem[];
  setInventory: React.Dispatch<React.SetStateAction<InventoryItem[]>>;
  toast?: Toast;
}

const COMPACT_KEY = 'nk_inv_compact';

const inp: CSSProperties = {
  width: '100%', border: '1px solid var(--border)', background: 'var(--s3)',
  color: 'var(--t1)', borderRadius: 'var(--r3)', padding: '12px 14px', outline: 'none', fontSize: 15,
};

const lbl: CSSProperties = {
  fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px',
  color: 'var(--t2)', marginBottom: 6, display: 'block',
};

const kpiBox: CSSProperties = {
  background: 'var(--s2)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px',
};

const kpiLabel: CSSProperties = {
  fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.6px', color: 'var(--t3)',
};

const kpiNum: CSSProperties = {
  fontSize: 22, fontWeight: 800, fontFamily: '"IBM Plex Mono",monospace',
  letterSpacing: '-1px', lineHeight: 1.1,
};

const kpiSub: CSSProperties = { fontSize: 10, color: 'var(--t3)' };

const tag = (bg: string, color: string): CSSProperties => ({
  fontSize: 9, padding: '2px 6px', background: bg, borderRadius: 4,
  color, fontWeight: 800, letterSpacing: '.5px',
});

export function Inventory({ inventory, setInventory, toast }: Props) {
  const [size, setSize] = useState('');
  const [brand, setBrand] = useState('');
  const [condition, setCondition] = useState('New');
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [location, setLocation] = useState('');
  const [filter, setFilter] = useState('');
  const [compact, setCompact] = useState<boolean>(() => load(COMPACT_KEY, false));
  const [bulkOpen, setBulkOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  /** 'all' | 'in' | 'out' | a rim tag such as 'R17'. */
  const [stockFilter, setStockFilter] = useState('all');

  useEffect(() => persist(COMPACT_KEY, compact), [compact]);

  const totalUnits = inventory.reduce((t, i) => t + Number(i.qty || 0), 0);
  const totalValue = inventory.reduce((t, i) => t + Number(i.qty || 0) * Number(i.cost || 0), 0);
  const outOfStock = inventory.filter((i) => Number(i.qty || 0) <= 0).length;
  const inStockCount = inventory.length - outOfStock;

  const rimFacets = useMemo(() => {
    const counts: Record<string, number> = {};
    inventory.forEach((i) => {
      const r = rimOf(i.size);
      if (r) counts[r] = (counts[r] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => Number(a[0].slice(1)) - Number(b[0].slice(1)));
  }, [inventory]);

  const add = () => {
    if (!size.trim()) { toast?.('Tire size required', 'err'); return; }
    const norm = normalizeTireSize(size) || size.trim();
    setInventory((prev) => {
      const arr = Array.isArray(prev) ? prev.slice() : [];
      // Same dedupe rule as the bulk import, so adding by hand and pasting
      // a list cannot produce two rows for the same pile of tires.
      const newKey = invDedupeKey({ size: norm, brand, condition, location });
      const matchIdx = arr.findIndex((i) => invDedupeKey(i) === newKey);
      if (matchIdx >= 0) {
        arr[matchIdx] = {
          ...arr[matchIdx],
          qty: Number(arr[matchIdx].qty || 0) + Number(qty || 1),
          cost: Number(cost || arr[matchIdx].cost || 0),
        };
      } else {
        arr.push(sanitizeInvItem({
          id: uid(), size: norm, brand, condition, qty: Number(qty || 1), cost: Number(cost || 0), location,
        }));
      }
      return arr;
    });
    setSize(''); setBrand(''); setQty(''); setCost(''); setLocation('');
    haptic(10);
    toast?.('Added to inventory', 'ok');
    setAddOpen(false);
  };

  const adjustQty = (id: string, delta: number) => {
    setInventory((prev) => (Array.isArray(prev) ? prev : []).map(
      (i) => (i.id === id ? { ...i, qty: Math.max(0, Number(i.qty || 0) + delta) } : i),
    ));
  };

  const del = (id: string) => {
    const item = (Array.isArray(inventory) ? inventory : []).find((i) => i.id === id);
    if (item && Number(item.qty || 0) > 0) {
      if (!confirm(`Mark ${item.size} as out of stock? (Sets quantity to 0 — tap trash again to remove the row.)`)) return;
      setInventory((prev) => (Array.isArray(prev) ? prev : []).map((i) => (i.id === id ? { ...i, qty: 0 } : i)));
      toast?.('Marked out of stock', 'info');
      return;
    }
    if (!confirm('Remove this empty inventory row permanently?')) return;
    setInventory((prev) => (Array.isArray(prev) ? prev : []).filter((i) => i.id !== id));
  };

  const filtered = useMemo(() => inventory
    .filter((i) => {
      if (stockFilter === 'in' && Number(i.qty || 0) <= 0) return false;
      if (stockFilter === 'out' && Number(i.qty || 0) > 0) return false;
      if (stockFilter.startsWith('R') && rimOf(i.size) !== stockFilter) return false;
      if (!filter.trim()) return true;
      const q = filter.toLowerCase();
      return (i.size || '').toLowerCase().includes(q)
        || (i.brand || '').toLowerCase().includes(q)
        || (i.location || '').toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const ar = Number((rimOf(a.size) || 'R0').slice(1)) || 0;
      const br = Number((rimOf(b.size) || 'R0').slice(1)) || 0;
      if (ar !== br) return ar - br;
      return (a.size || '').localeCompare(b.size || '');
    }), [inventory, stockFilter, filter]);

  /** Filtered rows chunked into [rim, items] sections. The list is already
   *  sorted by rim, so a single pass is enough. */
  const grouped = useMemo(() => {
    const groups: [string, InventoryItem[]][] = [];
    let curRim: string | null = null;
    let curList: InventoryItem[] | null = null;
    filtered.forEach((it) => {
      const r = rimOf(it.size) || 'Other';
      if (r !== curRim) { curRim = r; curList = []; groups.push([r, curList]); }
      curList!.push(it);
    });
    return groups;
  }, [filtered]);

  const facets = [
    { k: 'all', l: 'All', c: inventory.length },
    { k: 'in', l: 'In stock', c: inStockCount },
    { k: 'out', l: 'Out', c: outOfStock },
    ...rimFacets.map(([r, c]) => ({ k: r, l: r, c })),
  ];

  return (
    <div className="screen">
      <div className="page page-enter">

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <div className="section-label" style={{ margin: 0 }}>Inventory</div>
            <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 2 }}>
              {inventory.length} {inventory.length === 1 ? 'size' : 'sizes'} tracked
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn sm" onClick={() => setBulkOpen(true)}>📤 Bulk</button>
            <button className="btn primary sm press-scale" onClick={() => setAddOpen(!addOpen)} style={{ fontWeight: 700 }}>
              {addOpen ? '✕ Close' : '+ Add'}
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 12 }}>
          <div style={kpiBox}>
            <div style={kpiLabel}>Total Units</div>
            <div style={{ ...kpiNum, color: 'var(--t1)' }}>{totalUnits}</div>
            <div style={kpiSub}>{totalValue > 0 ? `Value: ${money(totalValue)}` : ' '}</div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>In Stock</div>
            <div style={{ ...kpiNum, color: inStockCount > 0 ? 'var(--green)' : 'var(--t2)' }}>{inStockCount}</div>
            <div style={kpiSub}>sizes available</div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>Out of Stock</div>
            <div style={{ ...kpiNum, color: outOfStock > 0 ? 'var(--red)' : 'var(--t2)' }}>{outOfStock}</div>
            <div style={kpiSub}>needs restock</div>
          </div>
          <div style={kpiBox}>
            <div style={kpiLabel}>Sizes</div>
            <div style={{ ...kpiNum, color: 'var(--t1)' }}>{inventory.length}</div>
            <div style={kpiSub}>unique entries</div>
          </div>
        </div>

        {addOpen && (
          <div className="card card-pad stack card-anim" style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 4 }}>
              Add a tire
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
              <div>
                <label style={lbl}>Tire size</label>
                <input type="text" value={size} onChange={(e) => setSize(e.target.value)} placeholder="225/65R17" style={inp} />
              </div>
              <div>
                <label style={lbl}>Condition</label>
                <select value={condition} onChange={(e) => setCondition(e.target.value)} style={inp}>
                  <option>New</option>
                  <option>Used</option>
                </select>
              </div>
            </div>
            <div>
              <label style={lbl}>Brand (optional)</label>
              <input type="text" value={brand} onChange={(e) => setBrand(e.target.value)} style={inp} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div>
                <label style={lbl}>Quantity</label>
                <input type="number" min="1" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="1" style={inp} />
              </div>
              <div>
                <label style={lbl}>Unit cost ($)</label>
                <input type="number" min="0" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" style={inp} />
              </div>
            </div>
            <div>
              <label style={lbl}>Location (optional)</label>
              <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Van, Storage, Garage…" style={inp} />
            </div>
            <button className="btn primary press-scale" onClick={add}>+ Add Tire</button>
          </div>
        )}

        <div className="card card-pad stack" style={{ marginBottom: 12, paddingBottom: 14 }}>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search by size, brand or location…"
            style={inp}
          />
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', WebkitOverflowScrolling: 'touch', paddingBottom: 2, margin: '0 -2px' }}>
            {facets.map((f) => (
              <button
                key={f.k}
                type="button"
                className={`chip sm${stockFilter === f.k ? ' active' : ''}`}
                onClick={() => setStockFilter(f.k)}
                style={{ flexShrink: 0 }}
              >
                {f.l} <span style={{ opacity: 0.6, marginLeft: 4, fontFamily: '"IBM Plex Mono",monospace' }}>{f.c}</span>
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--t3)' }}>
            <div>{filtered.length} {filtered.length === 1 ? 'result' : 'results'}</div>
            <button className="btn sm" style={{ padding: '4px 10px', fontSize: 11 }} onClick={() => setCompact(!compact)}>
              {compact ? 'Detail view' : 'Compact view'}
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="card card-pad" style={{ textAlign: 'center', color: 'var(--t3)', fontSize: 13, padding: '30px 20px' }}>
            <div style={{ fontSize: 36, marginBottom: 8, opacity: 0.5 }}>🛞</div>
            <div>No inventory items match your filters.</div>
          </div>
        ) : (
          grouped.map(([rim, items]) => (
            <div key={rim} style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px 6px' }}>
                <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--t2)', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  {rim === 'Other' ? 'Other' : `${rim}" rim`}
                </div>
                <div style={{ fontSize: 10, color: 'var(--t3)', fontFamily: '"IBM Plex Mono",monospace' }}>
                  {items.length} · {items.reduce((t, i) => t + Number(i.qty || 0), 0)}u
                </div>
              </div>

              <div className="card" style={{ padding: 0 }}>
                {items.map((i, idx) => {
                  const oos = Number(i.qty || 0) <= 0;
                  const isUsed = !!i.condition && i.condition.toLowerCase() === 'used';
                  const isLow = !oos && Number(i.qty || 0) === 1;
                  return (
                    <div
                      key={i.id}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px',
                        borderBottom: idx < items.length - 1 ? '1px solid var(--border2)' : 'none',
                        opacity: oos ? 0.6 : 1,
                        background: oos ? 'rgba(239,68,68,.025)' : 'transparent',
                      }}
                    >
                      {/* Stock-level spine: red out, amber last one, green healthy. */}
                      <div
                        style={{
                          width: 3, alignSelf: 'stretch', borderRadius: 2,
                          background: oos ? 'var(--red)' : isLow ? '#f59e0b' : 'var(--green)',
                          flexShrink: 0, minHeight: 38,
                        }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, color: 'var(--t1)', fontFamily: '"IBM Plex Mono",monospace', fontSize: 15, letterSpacing: '-.3px' }}>
                            {i.size}
                          </span>
                          {isUsed
                            ? <span style={{ ...tag('var(--s3)', 'var(--t3)'), fontWeight: 700 }}>USED</span>
                            : <span style={{ ...tag('rgba(34,197,94,.12)', 'var(--green)'), fontWeight: 700 }}>NEW</span>}
                          {oos
                            ? <span style={tag('rgba(239,68,68,.15)', 'var(--red)')}>OUT</span>
                            : isLow
                              ? <span style={tag('rgba(245,158,11,.15)', '#f59e0b')}>LOW</span>
                              : null}
                        </div>
                        {!compact && (i.brand || i.cost || i.location) && (
                          <div style={{ fontSize: 11, color: 'var(--t3)', marginTop: 3, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            {i.brand && <span style={{ color: 'var(--t2)', fontWeight: 600 }}>{i.brand}</span>}
                            {!!i.cost && <span style={{ fontFamily: '"IBM Plex Mono",monospace' }}>{money(i.cost)}/ea</span>}
                            {i.location && <span>📍 {i.location}</span>}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', background: 'var(--s3)', borderRadius: 10, padding: 2 }}>
                        <button
                          onClick={() => adjustQty(i.id, -1)}
                          style={{ width: 32, height: 32, border: 'none', background: 'transparent', color: oos ? 'var(--t3)' : 'var(--t1)', fontSize: 18, fontWeight: 700, borderRadius: 8, cursor: 'pointer' }}
                        >
                          −
                        </button>
                        <div style={{ minWidth: 36, textAlign: 'center', fontFamily: '"IBM Plex Mono",monospace', fontSize: 16, fontWeight: 800, color: oos ? 'var(--red)' : isLow ? '#f59e0b' : 'var(--t1)' }}>
                          {i.qty}
                        </div>
                        <button
                          onClick={() => adjustQty(i.id, 1)}
                          style={{ width: 32, height: 32, border: 'none', background: 'transparent', color: 'var(--blue)', fontSize: 18, fontWeight: 700, borderRadius: 8, cursor: 'pointer' }}
                        >
                          +
                        </button>
                      </div>

                      <button
                        onClick={() => del(i.id)}
                        style={{ width: 32, height: 32, border: 'none', background: 'rgba(239,68,68,.08)', color: 'var(--red)', fontSize: 14, borderRadius: 8, cursor: 'pointer', flexShrink: 0 }}
                      >
                        🗑
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}

        <BulkUploadModal
          open={bulkOpen}
          onClose={() => setBulkOpen(false)}
          inventory={inventory}
          setInventory={setInventory}
          toast={toast}
        />
      </div>
    </div>
  );
}
