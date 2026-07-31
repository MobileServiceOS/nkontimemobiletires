// src/components/settings/ExportDataSection.tsx
// ═══════════════════════════════════════════════════════════════════
//  Export Data — self-serve download of everything the app holds.
//
//  Ported from Mobile Service OS's ExportDataSection with one deliberate
//  difference: MSOS re-reads each collection from Firestore, because a
//  shared business can have teammates writing data this device has not
//  seen. N&K is single-operator and local-first, so the export is built
//  from live app state instead — which means it also works with the
//  phone offline at a job, exactly when a backup is most likely to be
//  wanted. What is on screen is what lands in the file.
//
//  JSON is the complete backup (including nested per-job inventory
//  deductions that cannot be expressed in a flat cell). The CSVs are the
//  spreadsheet-friendly extracts.
//
//  Owner-only: the export carries revenue, margin, and customer phone
//  numbers, so it is gated behind the same role check as pricing rules.
// ═══════════════════════════════════════════════════════════════════

import { useState } from 'react';
import { BUSINESS } from '@/config/business';
import { deliverTextFile } from '@/lib/download';
import {
  buildExpensesCsv, buildInventoryCsv, buildJobsCsv, jsonReplacer, stamp,
  type ExportRow,
} from '@/lib/exportData';
import type { Expense, InventoryItem, Job, Settings } from '@/types';

interface Props {
  jobs: Job[];
  inventory: InventoryItem[];
  expenses: Expense[];
  settings: Settings;
  /** False for the technician role — hides the section entirely. */
  canViewFinancials: boolean;
}

type Which = 'json' | 'jobs' | 'inventory' | 'expenses';

const help: React.CSSProperties = {
  fontSize: 12, color: 'var(--t3)', marginBottom: 10, lineHeight: 1.5,
};

export function ExportDataSection({ jobs, inventory, expenses, settings, canViewFinancials }: Props) {
  const [busy, setBusy] = useState<Which | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!canViewFinancials) return null;

  /** Shared runner: reflects the real outcome — a success confirmation or
   *  a surfaced error — never a silent reset that looks like it worked. */
  const run = async (
    which: Which,
    build: () => { filename: string; content: string; type: string },
  ): Promise<void> => {
    setBusy(which);
    setError(null);
    setNotice(null);
    try {
      const { filename, content, type } = build();
      await deliverTextFile(filename, content, type);
      setNotice(`Downloaded ${filename}.`);
    } catch (e) {
      setError((e as Error).message || 'Export failed.');
    } finally {
      setBusy(null);
    }
  };

  const exportJson = () => run('json', () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'nkontime-mobile-tires',
      businessName: settings.businessName || BUSINESS.legalName,
      counts: {
        jobs: jobs.length,
        inventory: inventory.length,
        expenses: expenses.length,
      },
      jobs,
      inventory,
      expenses,
      settings,
    };
    return {
      filename: `nk-export-${stamp()}.json`,
      content: JSON.stringify(payload, jsonReplacer, 2),
      type: 'application/json',
    };
  });

  const exportJobsCsv = () => run('jobs', () => ({
    filename: `nk-jobs-${stamp()}.csv`,
    content: buildJobsCsv(jobs as unknown as ExportRow[], settings),
    type: 'text/csv;charset=utf-8',
  }));

  const exportInventoryCsv = () => run('inventory', () => ({
    filename: `nk-inventory-${stamp()}.csv`,
    content: buildInventoryCsv(inventory as unknown as ExportRow[]),
    type: 'text/csv;charset=utf-8',
  }));

  const exportExpensesCsv = () => run('expenses', () => ({
    filename: `nk-expenses-${stamp()}.csv`,
    content: buildExpensesCsv(expenses as unknown as ExportRow[]),
    type: 'text/csv;charset=utf-8',
  }));

  return (
    <>
      <div className="section-label">Export Data</div>
      <div className="card card-pad stack">
        <p style={help}>
          Download a copy of your data. The JSON file is a complete backup of everything;
          the CSV files open directly in Excel / Google Sheets.
        </p>

        <button
          type="button"
          className="btn primary press-scale"
          style={{ width: '100%' }}
          disabled={busy !== null}
          onClick={exportJson}
        >
          {busy === 'json' ? 'Preparing…' : '💾 Download all data (JSON)'}
        </button>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" style={{ flex: 1, minWidth: 100 }} disabled={busy !== null} onClick={exportJobsCsv}>
            {busy === 'jobs' ? 'Preparing…' : `Jobs (${jobs.length})`}
          </button>
          <button type="button" className="btn" style={{ flex: 1, minWidth: 100 }} disabled={busy !== null} onClick={exportInventoryCsv}>
            {busy === 'inventory' ? 'Preparing…' : `Stock (${inventory.length})`}
          </button>
          <button type="button" className="btn" style={{ flex: 1, minWidth: 100 }} disabled={busy !== null} onClick={exportExpensesCsv}>
            {busy === 'expenses' ? 'Preparing…' : `Expenses (${expenses.length})`}
          </button>
        </div>

        {error && <p style={{ ...help, color: 'var(--red)', marginTop: 8, marginBottom: 0 }}>Export failed: {error}</p>}
        {notice && <p style={{ ...help, color: 'var(--green)', marginTop: 8, marginBottom: 0 }}>{notice}</p>}

        <p style={{ ...help, marginTop: 2, marginBottom: 0 }}>
          Includes jobs, inventory, expenses, and your settings. The jobs CSV adds a
          computed direct-cost and gross-profit column per job. It&apos;s a snapshot from
          right now — re-export anytime.
        </p>
      </div>
    </>
  );
}
