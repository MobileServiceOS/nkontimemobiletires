// src/lib/download.ts
// ═══════════════════════════════════════════════════════════════════
//  Handing a generated file to the user.
//
//  Ported from Mobile Service OS's deliverTextFile(), keeping its result
//  contract so the calling UI can report a real outcome rather than
//  optimistically claiming success. N&K ships as a web PWA only, so this
//  is the browser download path; the FileDeliveryResult shape is
//  preserved verbatim, which is what makes a native share-sheet branch a
//  drop-in addition if this app is ever wrapped in Capacitor.
// ═══════════════════════════════════════════════════════════════════

/** Outcome of deliverTextFile — lets the UI show real success/failure state. */
export interface FileDeliveryResult {
  /** Delivery completed without error. */
  ok: true;
  /** A native share sheet was presented (always false on the web). */
  shared: boolean;
  /** User dismissed a native share sheet before saving. Not a failure. */
  canceled?: boolean;
}

/**
 * Download `content` as `filename`.
 *
 * The anchor is appended to the document before clicking because Firefox
 * ignores a click on a detached node, and the object URL is revoked on a
 * delay — revoking it synchronously races the browser's own read and
 * produces a zero-byte file.
 */
export async function deliverTextFile(
  filename: string,
  content: string,
  mimeType: string,
): Promise<FileDeliveryResult> {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { ok: true, shared: false };
}
