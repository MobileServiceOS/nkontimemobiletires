// src/components/Banners.tsx
// ═══════════════════════════════════════════════════════════════════
//  Offline / update / install banners. Ported from Mobile Service OS.
//
//  All three sit above the bottom nav and only one can be visible at a
//  time, in that order of priority — being offline outranks an available
//  update, which outranks a suggestion to install. Stacking three bars
//  over the nav on a phone would cover the app.
//
//  The offline banner exists because the app KEEPS WORKING offline:
//  without a visible state, an operator has no way to tell whether a
//  logged job reached the server, and would either distrust the app or
//  re-enter work.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useState } from 'react';
import {
  EV_INSTALL_AVAILABLE, EV_UPDATE_AVAILABLE, applyServiceWorkerUpdate,
  clearInstallPrompt, getInstallPrompt, isStandalone,
} from '@/lib/pwa';

const INSTALL_DISMISSED_KEY = 'nk_install_dismissed';

const bar: React.CSSProperties = {
  position: 'fixed', left: 12, right: 12,
  bottom: 'calc(76px + env(safe-area-inset-bottom))',
  borderRadius: 14, padding: '10px 14px',
  display: 'flex', alignItems: 'center', gap: 10,
  zIndex: 100, boxShadow: '0 10px 30px rgba(0,0,0,.5)',
  fontSize: 13, fontWeight: 600,
  maxWidth: 'calc(100vw - 24px)',
};

export function Banners() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [updateReady, setUpdateReady] = useState(false);
  const [installReady, setInstallReady] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(
    () => localStorage.getItem(INSTALL_DISMISSED_KEY) === '1',
  );

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);

    const onUpdate = () => setUpdateReady(true);
    const onInstall = () => setInstallReady(true);
    window.addEventListener(EV_UPDATE_AVAILABLE, onUpdate);
    window.addEventListener(EV_INSTALL_AVAILABLE, onInstall);

    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
      window.removeEventListener(EV_UPDATE_AVAILABLE, onUpdate);
      window.removeEventListener(EV_INSTALL_AVAILABLE, onInstall);
    };
  }, []);

  if (!online) {
    return (
      <div style={{ ...bar, background: 'var(--s1)', border: '1px solid rgba(245,158,11,.4)', color: 'var(--t1)' }}>
        <span style={{ fontSize: 16 }}>📡</span>
        <span style={{ flex: 1 }}>
          Offline — jobs still save here and sync when you&apos;re back.
        </span>
      </div>
    );
  }

  if (updateReady) {
    return (
      <div style={{ ...bar, background: 'var(--s1)', border: '1px solid var(--blue)', color: 'var(--t1)' }}>
        <span style={{ fontSize: 16 }}>⬆️</span>
        <span style={{ flex: 1 }}>A new version is ready.</span>
        <button className="btn primary sm" onClick={applyServiceWorkerUpdate}>Update</button>
      </div>
    );
  }

  if (installReady && !installDismissed && !isStandalone()) {
    return (
      <div style={{ ...bar, background: 'var(--s1)', border: '1px solid var(--border)', color: 'var(--t1)' }}>
        <span style={{ fontSize: 16 }}>📲</span>
        <span style={{ flex: 1 }}>Add to your home screen for offline use.</span>
        <button
          className="btn primary sm"
          onClick={async () => {
            const prompt = getInstallPrompt();
            if (!prompt) return;
            await prompt.prompt();
            await prompt.userChoice;
            clearInstallPrompt();
            setInstallReady(false);
          }}
        >
          Install
        </button>
        <button
          className="btn sm"
          aria-label="Dismiss"
          onClick={() => {
            // Remembered, so declining once does not re-ask on every open.
            localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
            setInstallDismissed(true);
          }}
        >
          ✕
        </button>
      </div>
    );
  }

  return null;
}
