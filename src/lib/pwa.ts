// src/lib/pwa.ts
// ═══════════════════════════════════════════════════════════════════
//  Service-worker registration, update detection, and the install
//  prompt. Ported from Mobile Service OS.
//
//  Events are dispatched on `window` rather than wired through React
//  state, because these fire from browser lifecycle callbacks that have
//  no component to call into — the banners subscribe instead.
// ═══════════════════════════════════════════════════════════════════

export const EV_INSTALL_AVAILABLE = 'nk:install-available';
export const EV_UPDATE_AVAILABLE = 'nk:update-available';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;

/**
 * Register the worker, scoped to the deploy base path so it also works
 * from the GitHub Pages project subpath.
 *
 * Skipped in dev: a worker caching a Vite dev server's module graph
 * makes every edit look like it did not apply.
 */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (import.meta.env.DEV) return;

  const base = import.meta.env.BASE_URL || '/';
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .catch((e) => console.warn('[pwa] service worker registration failed:', e));
  });

  // The new worker taking control means the page is now running code
  // that may not match what is on screen — reload once, guarded so a
  // repeated controllerchange cannot loop.
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
}

export function setupInstallPrompt(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => {
    // Suppress Chrome's own mini-infobar so the app can ask at a moment
    // that makes sense instead.
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    window.dispatchEvent(new CustomEvent(EV_INSTALL_AVAILABLE));
  });
  window.addEventListener('appinstalled', () => { deferred = null; });
}

export const getInstallPrompt = (): BeforeInstallPromptEvent | null => deferred;
export const clearInstallPrompt = (): void => { deferred = null; };

/** True when running as an installed PWA rather than a browser tab. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches
    || (window.navigator as { standalone?: boolean }).standalone === true;
}

/**
 * Watch for a waiting worker and announce it.
 *
 * On deploy the browser installs the new worker alongside the active
 * one and parks it in `registration.waiting` until every tab closes —
 * which, for an installed PWA, can be never. So the banner offers the
 * reload explicitly rather than leaving the operator on a stale build.
 */
export function watchServiceWorkerUpdates(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

  navigator.serviceWorker.ready
    .then((registration) => {
      if (registration.waiting) {
        window.dispatchEvent(new CustomEvent(EV_UPDATE_AVAILABLE));
      }
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          // A controller already present means this is an UPDATE, not the
          // first install — only then is there anything to tell the user.
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            window.dispatchEvent(new CustomEvent(EV_UPDATE_AVAILABLE));
          }
        });
      });
    })
    .catch((e) => console.warn('[pwa] update detection setup failed:', e));
}

/** Activate the waiting worker now; controllerchange triggers the reload. */
export function applyServiceWorkerUpdate(): void {
  if (!('serviceWorker' in navigator)) {
    window.location.reload();
    return;
  }
  navigator.serviceWorker.getRegistration().then((registration) => {
    if (registration?.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    else window.location.reload();
  });
}
