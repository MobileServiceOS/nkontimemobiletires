// src/components/BulkUploadModal.tsx
// ═══════════════════════════════════════════════════════════════════
//  Paste-to-import for stock, with a mandatory preview step.
//
//  Nothing is written until the operator has seen every row classified
//  OK or ERR with a reason. Counting a van is error-prone and an import
//  that quietly swallows bad lines leaves stock wrong in a way nobody
//  notices until a job cannot be filled.
//
//  Three input shapes are accepted, because operators produce all three:
//    · CSV       — columns exported from a spreadsheet
//    · Shorthand — "225/65R17 used 2", typed while counting
//    · Notes     — free text pasted from Notes or a text message,
//                  "245/40R18 used 2 @$95" (ported from MSOS)
//
//  CSV and shorthand share a parser (lib/inventoryBulk); the notes mode
//  uses lib/inventoryNotesParser. Both emit the same ParsedRow, so the
//  preview and import path below is identical for all three.
// ═══════════════════════════════════════════════════════════════════

import { useState, type CSSProperties } from 'react';
import { haptic } from '@/lib/format';
import { mergeBulkInventory, parseBulkInventoryCSV, type ParseResult } from '@/lib/inventoryBulk';
import { parseInventoryNotes } from '@/lib/inventoryNotesParser';
import type { InventoryItem, Toast } from '@/types';

type Mode = 'csv' | 'notes';

interface Props {
  open: boolean;
  onClose: () => void;
  inventory: InventoryItem[];
  setInventory: (next: InventoryItem[]) => void;
  toast?: Toast;
}

const EXAMPLE =
  '275/55R20, Michelin, Used, 2, 65, 140, Van, Good tread\n225/60R17, Goodyear, New, 4, 95, 170, Storage, New set';

const NOTES_EXAMPLE =
  '225/65R17 x5 $80\n245/40R18 used 2 @$95\n275/35R20 Michelin 1 new $120\n235/65R16';

const overlay: CSSProperties = {
  position: 'fixed', inset: 0, background: 'rgba(0,0,0,.7)', zIndex: 9998,
  display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: 0,
};

const panel: CSSProperties = {
  width: '100%', maxWidth: 560, maxHeight: '90vh', background: 'var(--s1)',
  borderRadius: '16px 16px 0 0', border: '1px solid var(--border)',
  display: 'flex', flexDirection: 'column', animation: 'fadeSlideUp .25s ease',
  paddingBottom: 'env(safe-area-inset-bottom)',
};

const head: CSSProperties = {
  padding: '14px 18px', borderBottom: '1px solid var(--border)',
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
};

const body: CSSProperties = {
  padding: '14px 18px', overflowY: 'auto', flex: 1, WebkitOverflowScrolling: 'touch',
};

const lbl: CSSProperties = {
  fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.5px',
  color: 'var(--t2)', marginBottom: 6, display: 'block',
};

export function BulkUploadModal({ open, onClose, inventory, setInventory, toast }: Props) {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<Mode>('csv');
  const [parsed, setParsed] = useState<ParseResult | null>(null);

  if (!open) return null;

  const validCount = parsed ? parsed.rows.filter((r) => r.ok).length : 0;
  const errorCount = parsed ? parsed.rows.length - validCount : 0;

  const doParse = () => {
    const result: ParseResult = mode === 'notes'
      ? (() => {
          const rows = parseInventoryNotes(text);
          return { rows, errors: rows.filter((r) => !r.ok).map((r) => `Row ${r.rowNum}: ${r.errorMsg}`) };
        })()
      : parseBulkInventoryCSV(text);
    setParsed(result);
    if (result.rows.length === 0) toast?.('No rows found', 'err');
  };

  const doImport = () => {
    if (!parsed) return;
    const validRows = parsed.rows.filter((r) => r.ok);
    if (validRows.length === 0) { toast?.('No valid rows to import', 'err'); return; }
    const { nextInventory, added, merged } = mergeBulkInventory(inventory, validRows);
    setInventory(nextInventory);
    haptic(15);
    toast?.(`Imported: ${added} added, ${merged} merged`, 'ok');
    setText('');
    setParsed(null);
    onClose();
  };

  return (
    <div style={overlay} onClick={onClose}>
      <div style={panel} onClick={(e) => e.stopPropagation()}>
        <div style={head}>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--t1)' }}>Bulk Upload Stock</div>
          <button className="btn sm" onClick={onClose}>✕</button>
        </div>

        <div style={body}>
          {!parsed && (
            <div>
              <div className="chip-row" style={{ marginBottom: 10 }}>
                {([['csv', 'CSV / quick'], ['notes', 'Pasted notes']] as [Mode, string][]).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip${mode === m ? ' active' : ''}`}
                    onClick={() => setMode(m)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div style={{ fontSize: 13, color: 'var(--t2)', lineHeight: 1.5, marginBottom: 10 }}>
                {mode === 'csv' ? (
                  <>
                    Paste one tire per line. Either format works:<br />
                    <strong style={{ color: 'var(--t1)' }}>• CSV:</strong> tireSize, brand, condition, quantity, cost, sellingPrice, location, notes<br />
                    <strong style={{ color: 'var(--t1)' }}>• Quick:</strong> &quot;225/65R17 used 2&quot; or &quot;225/65R17 new 1 truck&quot;<br />
                    Duplicates (same size + brand + condition + location) will be merged.
                  </>
                ) : (
                  <>
                    Paste straight from Notes or a text message — no formatting needed.
                    Sizes, quantities, costs and new/used are read out of the text.
                    A line with a size but no quantity counts as one.
                    Lines with no size are flagged, not dropped.
                  </>
                )}
              </div>

              <div
                style={{
                  padding: '10px 12px', background: 'var(--s3)', border: '1px solid var(--border2)',
                  borderRadius: 8, fontFamily: '"IBM Plex Mono",monospace', fontSize: 11,
                  color: 'var(--t3)', marginBottom: 10, whiteSpace: 'pre-wrap',
                }}
              >
                {mode === 'csv' ? EXAMPLE : NOTES_EXAMPLE}
              </div>

              <label style={lbl}>{mode === 'csv' ? 'CSV-style rows' : 'Pasted notes'}</label>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={9}
                placeholder={mode === 'csv'
                  ? '275/55R20, Michelin, Used, 2, 65, 140, Van, Good tread'
                  : '225/65R17 x5 $80'}
                style={{
                  width: '100%', border: '1px solid var(--border)', background: 'var(--s3)',
                  color: 'var(--t1)', borderRadius: 8, padding: '10px 12px',
                  fontFamily: '"IBM Plex Mono",monospace', fontSize: 13,
                  resize: 'vertical', minHeight: 140, outline: 'none',
                }}
              />
              <button className="btn primary" style={{ width: '100%', marginTop: 10, padding: 12 }} onClick={doParse}>
                Preview Import
              </button>
            </div>
          )}

          {parsed && (
            <div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                <span className="pill green">{validCount} valid</span>
                {errorCount > 0 && <span className="pill red">{errorCount} errors</span>}
              </div>

              <div style={{ maxHeight: 300, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 10 }}>
                {parsed.rows.map((r) => (
                  <div key={r.rowNum} style={{ padding: '10px 12px', borderBottom: '1px solid var(--border2)', fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                      <div
                        style={{
                          fontFamily: '"IBM Plex Mono",monospace', fontSize: 11,
                          color: r.ok ? 'var(--t1)' : 'var(--red)',
                          flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        }}
                      >
                        Row {r.rowNum}: {r.raw}
                      </div>
                      <span className={r.ok ? 'pill green sm' : 'pill red sm'}>{r.ok ? 'OK' : 'ERR'}</span>
                    </div>
                    {r.ok && (
                      <div style={{ marginTop: 4, color: 'var(--t3)', fontSize: 11 }}>
                        {r.item.size} · {r.item.brand || '—'} · {r.item.condition} · qty {r.item.qty}
                        {r.item.cost ? ` · $${r.item.cost} each` : ''}
                        {r.item.location ? ` · ${r.item.location}` : ''}
                      </div>
                    )}
                    {!r.ok && <div style={{ marginTop: 4, color: 'var(--red)', fontSize: 11 }}>{r.errorMsg}</div>}
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn" style={{ flex: 1, padding: 12 }} onClick={() => setParsed(null)}>← Back</button>
                <button
                  className="btn primary"
                  style={{ flex: 2, padding: 12 }}
                  onClick={doImport}
                  disabled={validCount === 0}
                >
                  Import {validCount} {validCount === 1 ? 'row' : 'rows'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
