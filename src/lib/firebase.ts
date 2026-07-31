// src/lib/firebase.ts
// ═══════════════════════════════════════════════════════════════════
//  Firebase init + the raw read/write helpers for the four collections
//  this app owns: nk_jobs, nk_inventory, nk_expenses, and the single
//  nk_settings/main document.
//
//  Two things here are load-bearing and must not be "cleaned up":
//
//  1. fbSet() JSON-stringifies any nested object before writing. Live
//     documents were written that way by every prior build, so the
//     hydrate* helpers parse them back on read. Writing raw nested maps
//     instead would produce documents the deployed app cannot read.
//  2. Every failure is logged and swallowed rather than thrown. The app
//     is local-first — losing the network must degrade to offline, never
//     surface as a crash mid-job.
//
//  The apiKey below is intentionally public: it identifies the project,
//  not the user. Access is enforced by Firestore Rules.
// ═══════════════════════════════════════════════════════════════════

import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  collection, doc, deleteDoc, getDocs, getFirestore, onSnapshot, setDoc, writeBatch,
  type CollectionReference, type DocumentData, type DocumentReference, type Firestore,
} from 'firebase/firestore';

export const FB_CFG = {
  apiKey: 'AIzaSyC47qS0Ypse6H4UiCA8htvI6uAY4oSaTEo',
  authDomain: 'nkontimemobiletires-160d9.firebaseapp.com',
  projectId: 'nkontimemobiletires-160d9',
  storageBucket: 'nkontimemobiletires-160d9.firebasestorage.app',
  messagingSenderId: '974188763657',
  appId: '1:974188763657:web:83ade3a0502962f4d636d8',
};

let _app: FirebaseApp | null = null;
let _db: Firestore | null = null;
let _auth: Auth | null = null;

try {
  _app = initializeApp(FB_CFG);
  _db = getFirestore(_app);
  _auth = getAuth(_app);
} catch (e) {
  console.warn('Firebase init:', e);
}

export const db = (): Firestore | null => _db;
export const auth = (): Auth | null => _auth;

export const COL = {
  jobs: 'nk_jobs',
  inventory: 'nk_inventory',
  expenses: 'nk_expenses',
  settings: 'nk_settings',
  /** Operator-entered customer detail only — notes, tags, gate codes.
   *  Totals and visit history are derived from jobs (see lib/customers). */
  customers: 'nk_customers',
} as const;

const col = (name: string): CollectionReference<DocumentData> | null =>
  _db ? collection(_db, name) : null;

export const jobCol = () => col(COL.jobs);
export const invCol = () => col(COL.inventory);
export const expCol = () => col(COL.expenses);
export const custCol = () => col(COL.customers);
export const settingDoc = (): DocumentReference<DocumentData> | null =>
  _db ? doc(_db, COL.settings, 'main') : null;

/** The signed-out placeholder user. Local-only mode writes nothing to Firestore. */
export const LOCAL_USER = { uid: 'local' };
export const isLocalUser = (u: { uid?: string } | null | undefined): boolean =>
  !u || u.uid === 'local';

/**
 * Write one document, flattening nested objects to JSON strings.
 *
 * `undefined` values are dropped (Firestore rejects them); `null` is kept
 * as an explicit null so a field can be cleared. See the file header for
 * why the stringification has to stay.
 */
export async function fbSet(
  target: CollectionReference<DocumentData> | null,
  id: string | number,
  data: Record<string, unknown>,
): Promise<void> {
  if (!target) return;
  const clean: Record<string, unknown> = {};
  for (const k of Object.keys(data || {})) {
    const v = data[k];
    if (v === undefined) continue;
    if (v === null) { clean[k] = null; continue; }
    if (typeof v === 'object') { clean[k] = JSON.stringify(v); continue; }
    clean[k] = v;
  }
  clean.id = String(id);
  try {
    await setDoc(doc(target, String(id)), clean);
  } catch (e) {
    console.warn('fbSet:', e);
  }
}

export async function fbDel(
  target: CollectionReference<DocumentData> | null,
  id: string | number,
): Promise<void> {
  if (!target) return;
  try {
    await deleteDoc(doc(target, String(id)));
  } catch (e) {
    console.warn('fbDel:', e);
  }
}

/** Read a whole collection once. Used by the data export. */
export async function fbReadAll(
  target: CollectionReference<DocumentData> | null,
): Promise<Record<string, unknown>[]> {
  if (!target) return [];
  const snap = await getDocs(target);
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
}

/**
 * Subscribe to a collection, coalescing bursts into one callback per
 * 250ms. Firestore fires a snapshot per document on the initial load of a
 * large collection; without this the whole tree re-rendered dozens of
 * times on every app open.
 *
 * Snapshot errors never reach the data callback — local state is kept
 * intact, because a permissions blip must not blank the operator's jobs.
 * But the listener DOES report the failure through `onError`, so a caller
 * tracking readiness can tell "settled, denied" apart from "still
 * waiting". Without that distinction a collection the rules reject leaves
 * a readiness counter hanging forever.
 */
export function fbListen(
  target: CollectionReference<DocumentData> | null,
  cb: (docs: Record<string, unknown>[]) => void,
  onError?: (e: unknown) => void,
): () => void {
  if (!target) { cb([]); return () => {}; }
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingDocs: Record<string, unknown>[] | null = null;
  const unsub = onSnapshot(
    target,
    (s) => {
      pendingDocs = s.docs.map((d) => ({ ...d.data(), id: d.id }));
      if (timer) return;
      timer = setTimeout(() => {
        const docs = pendingDocs;
        pendingDocs = null;
        timer = null;
        if (docs) cb(docs);
      }, 250);
    },
    (e) => {
      console.warn('fbListen error (keeping local state):', e);
      onError?.(e);
    },
  );
  return () => {
    if (timer) { clearTimeout(timer); timer = null; }
    unsub();
  };
}

export type BatchOp =
  | { type: 'set'; ref: DocumentReference<DocumentData>; data: Record<string, unknown> }
  | { type: 'delete'; ref: DocumentReference<DocumentData> };

export async function fbBatch(ops: BatchOp[]): Promise<void> {
  if (!_db || ops.length === 0) return;
  try {
    const b = writeBatch(_db);
    for (const op of ops) {
      if (op.type === 'set') b.set(op.ref, op.data);
      else b.delete(op.ref);
    }
    await b.commit();
  } catch (e) {
    console.warn('fbBatch:', e);
  }
}

/** Build a document ref inside one of this app's collections. */
export const docRef = (
  target: CollectionReference<DocumentData>,
  id: string | number,
): DocumentReference<DocumentData> => doc(target, String(id));

// ── Hydration: undo fbSet()'s stringification on read ───────────────────

function safeParse(v: unknown): unknown {
  if (v === null || v === undefined) return v;
  if (typeof v !== 'string') return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
}

/** Restore a job document's array/object fields after fbSet flattened them. */
export function hydrateJobDoc(raw: Record<string, unknown>): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return raw;
  const out = { ...raw };
  if (typeof out.inventoryDeductions === 'string') {
    out.inventoryDeductions = safeParse(out.inventoryDeductions);
  }
  if (!Array.isArray(out.inventoryDeductions)) out.inventoryDeductions = null;
  if (typeof out.inventoryUsed === 'string') {
    out.inventoryUsed = safeParse(out.inventoryUsed);
  }
  if (!out.inventoryUsed || typeof out.inventoryUsed !== 'object') out.inventoryUsed = null;
  return out;
}

/** Same for the settings doc, whose nested pricing maps are stored as JSON
 *  strings. Only values that actually look like JSON are parsed, so a plain
 *  string field beginning with "{" is left alone if it does not parse. */
export function hydrateSettingsDoc(raw: Record<string, unknown>): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return raw;
  const out = { ...raw };
  for (const k of Object.keys(out)) {
    const v = out[k];
    if (typeof v === 'string' && (v.startsWith('{') || v.startsWith('['))) {
      const parsed = safeParse(v);
      if (parsed && typeof parsed === 'object') out[k] = parsed;
    }
  }
  return out;
}
