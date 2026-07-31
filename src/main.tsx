// src/main.tsx
// ═══════════════════════════════════════════════════════════════════
//  Entry point: mount the app and install the mobile keyboard fix.
// ═══════════════════════════════════════════════════════════════════

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/App';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { registerServiceWorker, setupInstallPrompt, watchServiceWorkerUpdates } from '@/lib/pwa';
import '@/styles/app.css';

/**
 * On iOS Safari and Android Chrome, focusing an input often leaves it
 * hidden behind the keyboard or the bottom nav. Scroll the focused
 * element into view once the keyboard has finished sliding up — the
 * delay is the animation, and scrolling before it lands does nothing.
 *
 * Registered in the capture phase so it fires for inputs inside the
 * app's nested scroll containers.
 */
function installKeyboardScrollFix(): void {
  const FOCUSABLE = 'input,select,textarea';
  document.addEventListener('focusin', (ev) => {
    const el = ev.target as HTMLElement | null;
    if (!el?.matches?.(FOCUSABLE)) return;
    setTimeout(() => {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch { /* older WebView without smooth scrolling */ }
    }, 280);
  }, true);
}

installKeyboardScrollFix();

// PWA: cache the shell so the app opens without signal, and surface a
// waiting update rather than leaving an installed app on a stale build.
registerServiceWorker();
watchServiceWorkerUpdates();
setupInstallPrompt();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}
