// src/App.tsx
// ═══════════════════════════════════════════════════════════════════
//  App shell: state ownership, sync, and tab routing.
//
//  The data model is LOCAL-FIRST. Every mutation lands in React state and
//  localStorage immediately; Firestore is an overlay that syncs in the
//  background. That ordering is deliberate — the operator is often in a
//  parking lot on one bar of signal, and a job must save whether or not
//  the write reaches the server.
//
//  Writes are debounced per collection (500ms settings, 800ms inventory
//  and expenses) because these screens fire an update on every keystroke
//  and quantity tap; without it a single price edit would be a dozen
//  document writes.
// ═══════════════════════════════════════════════════════════════════

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { Header } from '@/components/Header';
import { Banners } from '@/components/Banners';
import { MoreSheet } from '@/components/MoreSheet';
import { ToastHost, type ToastMessage } from '@/components/ToastHost';
import { BUSINESS, LOGO_SRC } from '@/config/business';
import { DEFAULT_SETTINGS, EMPTY_JOB } from '@/config/defaults';
import { NK_SEED_INVENTORY, NK_SEED_KEY } from '@/config/seedInventory';
import { deriveCustomers } from '@/lib/customers';
import { TODAY, haptic } from '@/lib/format';
import { createSyncTracker } from '@/lib/syncState';
import {
  auth, custCol, db, docRef, expCol, fbBatch, fbDel, fbListen, fbSet, hydrateJobDoc,
  hydrateSettingsDoc, invCol, isLocalUser, jobCol, settingDoc, type BatchOp,
} from '@/lib/firebase';
import { mergeBulkInventory } from '@/lib/inventoryBulk';
import { restoreInventoryDeduction } from '@/lib/inventoryPlan';
import { isStatusCancelled } from '@/lib/jobStatus';
import { sendInvoice } from '@/lib/invoice';
import { migrateOldJobs } from '@/lib/migrate';
import { openReviewSMS } from '@/lib/review';
import { sanitizeInvItem, sanitizeJob } from '@/lib/sanitize';
import { KEYS, WIPE_KEY, load, persist } from '@/lib/storage';
import { AddJob } from '@/pages/AddJob';
import { AuthScreen } from '@/pages/AuthScreen';
import { CustomerProfile } from '@/pages/CustomerProfile';
import { Customers } from '@/pages/Customers';
import { Dashboard } from '@/pages/Dashboard';
import { Expenses } from '@/pages/Expenses';
import { History } from '@/pages/History';
import { Insights } from '@/pages/Insights';
import { Inventory } from '@/pages/Inventory';
import { Payouts } from '@/pages/Payouts';
import { Settings } from '@/pages/Settings';
import type {
  CustomerOverride, Expense, InventoryItem, Job, JobForm, QuotableJob,
  Settings as SettingsType, SyncStatus, TabId, ToastKind,
} from '@/types';

/**
 * The six primary destinations. Everything reviewed after the fact —
 * insights, expenses, payouts, settings — lives behind More, because the
 * nav grid is six columns wide and a seventh drops tap targets below the
 * 44pt minimum on a small phone.
 */
const TABS: { id: TabId | 'more'; label: string; ico: string }[] = [
  { id: 'dashboard', label: 'Home', ico: '🏠' },
  { id: 'history', label: 'History', ico: '📋' },
  { id: 'add', label: 'Add', ico: '＋' },
  { id: 'customers', label: 'People', ico: '👤' },
  { id: 'inventory', label: 'Stock', ico: '🛞' },
  { id: 'more', label: 'More', ico: '⋯' },
];

/** Tabs reached from More still light up its nav button. */
const MORE_TABS: TabId[] = ['insights', 'expenses', 'payouts', 'settings'];

/** Every listener that reports into the sync-readiness tracker. */
const SYNC_SOURCES = ['jobs', 'inventory', 'expenses', 'customers', 'settings'] as const;

/** How long after a local wipe to ignore incoming Firestore snapshots, so
 *  the server's copy of just-deleted data does not immediately restore it. */
const WIPE_GRACE_MS = 10_000;

export function App() {
  // ── Auth ────────────────────────────────────────────────────────
  const [user, setUser] = useState<User | { uid: string } | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);

  // ── Core state, seeded from localStorage ────────────────────────
  const [jobs, setJobs] = useState<Job[]>(() => migrateOldJobs());
  const [settings, setSettings] = useState<SettingsType>(() => ({
    ...DEFAULT_SETTINGS,
    ...load<Partial<SettingsType>>(KEYS.settings, {}),
  }));
  const [inventory, setInventory] = useState<InventoryItem[]>(() => {
    const stored = load<InventoryItem[] | null>(KEYS.inventory, null);
    return Array.isArray(stored) ? stored : [];
  });
  const [expenses, setExpenses] = useState<Expense[]>(() => load<Expense[]>(KEYS.expenses, []));
  /** Only the operator-entered half of a customer. Everything else is
   *  derived from jobs — see lib/customers. */
  const [customerOverrides, setCustomerOverrides] = useState<CustomerOverride[]>(
    () => load<CustomerOverride[]>(KEYS.customers, []),
  );

  // ── UI ──────────────────────────────────────────────────────────
  const [tab, setTab] = useState<TabId>('dashboard');
  const [form, setForm] = useState<JobForm>(() => EMPTY_JOB());
  const [recentSizes, setRecentSizes] = useState<string[]>(() => load<string[]>(KEYS.sizes, []));
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [activeCustomerId, setActiveCustomerId] = useState<string | null>(null);
  const toastIdRef = useRef(0);

  const toast = useCallback((msg: string, kind?: ToastKind) => {
    const id = ++toastIdRef.current;
    setToasts((p) => [...p, { id, msg, kind }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 2400);
  }, []);

  // ── Auth listener ───────────────────────────────────────────────
  useEffect(() => {
    const a = auth();
    if (!a) {
      // Firebase unavailable — run entirely on local storage.
      setUser({ uid: 'local' });
      setAuthReady(true);
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(a, (u) => {
      setUser(u || null);
      setAuthReady(true);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // ── Local persistence ───────────────────────────────────────────
  useEffect(() => persist(KEYS.jobs, jobs), [jobs]);
  useEffect(() => persist(KEYS.settings, settings), [settings]);
  useEffect(() => persist(KEYS.inventory, inventory), [inventory]);
  useEffect(() => persist(KEYS.expenses, expenses), [expenses]);
  useEffect(() => persist(KEYS.sizes, recentSizes), [recentSizes]);
  useEffect(() => persist(KEYS.customers, customerOverrides), [customerOverrides]);

  // ── One-time stock seed ─────────────────────────────────────────
  // Merges the initial count in without clobbering anything already
  // present, and strips the placeholder rows ("inv001"…) that an earlier
  // build shipped as demo data and which showed up as phantom OUT rows.
  useEffect(() => {
    try {
      if (load(NK_SEED_KEY, false)) return;
      if (!Array.isArray(NK_SEED_INVENTORY) || NK_SEED_INVENTORY.length === 0) return;
      setInventory((prev) => {
        const cur = Array.isArray(prev) ? prev : [];
        const purged = cur.filter((i) => !/^inv0\d{2,3}$/.test(String(i.id || '')));
        const seedRows = NK_SEED_INVENTORY.map((i) => ({ ok: true as const, item: i }));
        const { nextInventory, added, merged } = mergeBulkInventory(purged, seedRows);
        const purgedCount = cur.length - purged.length;
        toast(
          `Inventory seeded: ${added} added, ${merged} merged${purgedCount ? `, ${purgedCount} placeholders removed` : ''}`,
          'ok',
        );
        return nextInventory;
      });
      persist(NK_SEED_KEY, true);
    } catch (e) {
      console.warn('seed inventory:', e);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Firestore read overlay ──────────────────────────────────────
  useEffect(() => {
    if (!user || isLocalUser(user) || !db()) {
      setSyncStatus('local');
      return;
    }
    setSyncStatus('syncing');
    const unsubs: (() => void)[] = [];

    // Readiness settles on EITHER outcome — see lib/syncState for why
    // counting only successes pinned the badge on "Sync" forever.
    const tracker = createSyncTracker(SYNC_SOURCES, (failures) => {
      if (failures.length > 0) {
        console.warn(
          `[sync] connected, but these collections were not readable: ${failures.join(', ')}. `
          + 'Check the Firestore rules for them.',
        );
      }
      setSyncStatus('connected');
    });
    const settle = (name: string, err?: unknown) => tracker.settle(name, err);

    const recentlyWiped = () => Date.now() - (Number(load(WIPE_KEY, 0)) || 0) < WIPE_GRACE_MS;

    unsubs.push(fbListen(jobCol(), (docs) => {
      if (!recentlyWiped()) setJobs(docs.map(hydrateJobDoc).map(sanitizeJob));
      settle('jobs');
    }, (e) => settle('jobs', e)));

    unsubs.push(fbListen(invCol(), (docs) => {
      if (!recentlyWiped()) setInventory(docs.map(sanitizeInvItem));
      settle('inventory');
    }, (e) => settle('inventory', e)));

    unsubs.push(fbListen(expCol(), (docs) => {
      setExpenses(docs as unknown as Expense[]);
      settle('expenses');
    }, (e) => settle('expenses', e)));

    unsubs.push(fbListen(custCol(), (docs) => {
      setCustomerOverrides(docs as unknown as CustomerOverride[]);
      settle('customers');
    }, (e) => settle('customers', e)));

    const sDoc = settingDoc();
    if (sDoc) {
      unsubs.push(onSnapshot(
        sDoc,
        (d) => {
          if (d.exists()) {
            const h = hydrateSettingsDoc(d.data());
            // Merge, don't replace: a doc written by an older build may be
            // missing fields that must keep their local/default values.
            setSettings((p) => ({ ...p, ...h }));
          }
          settle('settings');
        },
        (e) => { console.warn('settings sync:', e); settle('settings', e); },
      ));
    } else {
      settle('settings');
    }

    return () => unsubs.forEach((u) => { try { u(); } catch { /* already torn down */ } });
  }, [user]);

  // ── Firestore write overlay (debounced) ─────────────────────────
  useEffect(() => {
    const sDoc = settingDoc();
    if (!user || isLocalUser(user) || !sDoc) return;
    const t = setTimeout(() => {
      setDoc(sDoc, settings, { merge: true }).catch((e) => console.warn('settings write:', e));
    }, 500);
    return () => clearTimeout(t);
  }, [settings, user]);

  useEffect(() => {
    if (!user || isLocalUser(user) || !db()) return;
    const t = setTimeout(() => {
      const c = invCol();
      if (!c) return;
      const ops: BatchOp[] = inventory.map((i) => ({
        type: 'set', ref: docRef(c, i.id), data: i as unknown as Record<string, unknown>,
      }));
      fbBatch(ops);
    }, 800);
    return () => clearTimeout(t);
  }, [inventory, user]);

  useEffect(() => {
    if (!user || isLocalUser(user) || !db()) return;
    const t = setTimeout(() => {
      const c = expCol();
      if (!c) return;
      const ops: BatchOp[] = expenses.map((e) => ({
        type: 'set', ref: docRef(c, e.id), data: e as unknown as Record<string, unknown>,
      }));
      fbBatch(ops);
    }, 800);
    return () => clearTimeout(t);
  }, [expenses, user]);

  useEffect(() => {
    if (!user || isLocalUser(user) || !db()) return;
    const t = setTimeout(() => {
      const c = custCol();
      if (!c) return;
      const ops: BatchOp[] = customerOverrides.map((o) => ({
        type: 'set', ref: docRef(c, o.id), data: o as unknown as Record<string, unknown>,
      }));
      fbBatch(ops);
    }, 800);
    return () => clearTimeout(t);
  }, [customerOverrides, user]);

  // ── Customers ───────────────────────────────────────────────────
  // Assembled from job history on every change rather than stored, so a
  // corrected name or phone on a job is reflected immediately and there
  // is no rollup that can fall out of step with what was logged.
  const customers = useMemo(
    () => deriveCustomers(jobs, customerOverrides, settings),
    [jobs, customerOverrides, settings],
  );

  const activeCustomer = useMemo(
    () => (activeCustomerId ? customers.find((c) => c.id === activeCustomerId) ?? null : null),
    [customers, activeCustomerId],
  );

  const openCustomer = useCallback((id: string) => {
    setActiveCustomerId(id);
    setTab('customerProfile');
  }, []);

  const saveCustomerOverride = useCallback((patch: CustomerOverride) => {
    setCustomerOverrides((prev) => {
      const i = prev.findIndex((o) => o.id === patch.id);
      const arr = prev.slice();
      if (i >= 0) arr[i] = { ...arr[i], ...patch };
      else arr.push(patch);
      return arr;
    });
    toast('Customer saved', 'ok');
  }, [toast]);

  // ── Job operations ──────────────────────────────────────────────
  const saveJob = useCallback(async (job: Job) => {
    setJobs((prev) => {
      const i = prev.findIndex((j) => j.id === job.id);
      const arr = prev.slice();
      if (i >= 0) {
        // Cancelling an existing job returns whatever tires it consumed —
        // the same refund deleting it performs. Without this, a job that is
        // cancelled rather than deleted leaves its stock permanently
        // deducted, and the van's count drifts below what is on it.
        const wasActive = !isStatusCancelled(arr[i].status);
        if (wasActive && isStatusCancelled(job.status) && arr[i].inventoryDeductions) {
          restoreInventoryDeduction(arr[i].inventoryDeductions, setInventory);
          job = { ...job, inventoryDeductions: null, inventoryDeducted: false };
        }
        arr[i] = job;
      } else {
        arr.push(job);
      }
      return arr;
    });
    if (job.tireSize) {
      setRecentSizes((prev) => [job.tireSize, ...prev.filter((s) => s !== job.tireSize)].slice(0, 12));
    }
    if (user && !isLocalUser(user)) await fbSet(jobCol(), job.id, job as unknown as Record<string, unknown>);
  }, [user]);

  const deleteJob = useCallback(async (j: Job) => {
    if (!confirm('Delete this job?')) return;
    setJobs((prev) => prev.filter((x) => x.id !== j.id));
    // Put any tires this job consumed back on the van.
    if (j.inventoryDeductions) restoreInventoryDeduction(j.inventoryDeductions, setInventory);
    if (user && !isLocalUser(user)) await fbDel(jobCol(), j.id);
    toast('Job deleted', 'ok');
  }, [user, toast]);

  const editJob = useCallback((j: Job) => {
    setForm({ ...j });
    setTab('add');
  }, []);

  const onInvoice = useCallback((j: Job) => {
    sendInvoice(j).catch((e) => {
      console.warn('invoice:', e);
      toast('Could not build the invoice', 'err');
    });
  }, [toast]);

  const onReview = useCallback((j: Job) => {
    openReviewSMS(j.customerPhone, settings.googleReviewUrl, j.customerName, j.service, j.area);
  }, [settings]);

  /** Clone a past job into a fresh entry — same service, today's date. */
  const repeatJob = useCallback((j: Job) => {
    setForm({ ...j, id: '', date: TODAY(), startTime: '' });
    setTab('add');
  }, []);

  /** Carry a Quick Quote from the dashboard into the full job form. */
  const startJobFromQuote = useCallback((draft: QuotableJob) => {
    setForm((p) => ({ ...p, ...draft, id: '', date: TODAY(), startTime: '' } as JobForm));
    setTab('add');
  }, []);

  const onSignOut = useCallback(() => {
    const a = auth();
    if (a) signOut(a).catch(() => { /* already signed out */ });
  }, []);

  const canSignOut = useMemo(() => !!user && !isLocalUser(user), [user]);

  // ── Boot / auth gates ───────────────────────────────────────────
  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#0a0a0f' }}>
        <img
          src={LOGO_SRC}
          alt="NK"
          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          className="logo-pulse"
          style={{ width: 80, height: 80, objectFit: 'contain', borderRadius: 18, marginBottom: 16, boxShadow: '0 4px 20px rgba(0,0,0,.6)' }}
        />
        <div className="shimmer-text" style={{ fontSize: 20, fontWeight: 700 }}>{BUSINESS.name}</div>
        <div style={{ color: '#555', fontSize: 12, marginTop: 6 }}>Loading…</div>
      </div>
    );
  }

  if (auth() && authReady && !user) {
    return <AuthScreen onAuth={(u) => setUser(u)} />;
  }

  return (
    <div className="app" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Header syncStatus={syncStatus} onSignOut={canSignOut ? onSignOut : null} />

      <div style={{ flex: 1, overflow: 'auto', WebkitOverflowScrolling: 'touch' }}>
        {tab === 'dashboard' && (
          <Dashboard
            jobs={jobs}
            settings={settings}
            setTab={setTab}
            inventory={inventory}
            onRepeat={repeatJob}
            onStartJob={startJobFromQuote}
          />
        )}
        {tab === 'add' && (
          <AddJob
            form={form}
            setForm={setForm}
            onSave={saveJob}
            settings={settings}
            recentSizes={recentSizes}
            inventory={inventory}
            customers={customers}
            onOpenCustomer={openCustomer}
            toast={toast}
          />
        )}
        {tab === 'history' && (
          <History
            jobs={jobs}
            settings={settings}
            onEdit={editJob}
            onDelete={deleteJob}
            onInvoice={onInvoice}
            onReview={onReview}
          />
        )}
        {tab === 'inventory' && (
          <Inventory inventory={inventory} setInventory={setInventory} jobs={jobs} toast={toast} />
        )}
        {tab === 'customers' && <Customers customers={customers} onOpen={openCustomer} />}
        {tab === 'customerProfile' && activeCustomer && (
          <CustomerProfile
            customer={activeCustomer}
            settings={settings}
            onBack={() => setTab('customers')}
            onSaveOverride={saveCustomerOverride}
            onRepeatJob={repeatJob}
            onReview={onReview}
          />
        )}
        {/* The customer was deleted out from under the profile — most
            likely their last job was removed. Fall back rather than
            rendering a blank screen with no way out. */}
        {tab === 'customerProfile' && !activeCustomer && (
          <Customers customers={customers} onOpen={openCustomer} />
        )}
        {tab === 'insights' && <Insights jobs={jobs} expenses={expenses} settings={settings} />}
        {tab === 'expenses' && <Expenses expenses={expenses} setExpenses={setExpenses} toast={toast} />}
        {tab === 'payouts' && <Payouts jobs={jobs} settings={settings} />}
        {tab === 'settings' && (
          <Settings
            settings={settings}
            setSettings={setSettings}
            jobs={jobs}
            inventory={inventory}
            expenses={expenses}
            toast={toast}
          />
        )}
      </div>

      <div className="bottom-nav">
        {TABS.map((t) => {
          const active = t.id === 'more'
            ? moreOpen || MORE_TABS.includes(tab)
            // The profile is reached from the directory, so it keeps the
            // People tab lit rather than leaving nothing selected.
            : tab === t.id || (t.id === 'customers' && tab === 'customerProfile');
          return (
            <button
              key={t.id}
              className={`nav-btn${active ? ' active' : ''}${t.id === 'add' ? ' nav-log' : ''}`}
              data-id={t.id}
              onClick={() => {
                haptic(8);
                if (t.id === 'more') setMoreOpen(true);
                else setTab(t.id as TabId);
              }}
            >
              <div className="nav-ico">{t.ico}</div>
              <div>{t.label}</div>
            </button>
          );
        })}
      </div>

      {moreOpen && (
        <MoreSheet
          onClose={() => setMoreOpen(false)}
          onPick={setTab}
          showFinancials={(settings.userRole || 'owner') !== 'tech'}
        />
      )}

      <Banners />
      <ToastHost toasts={toasts} />
    </div>
  );
}
