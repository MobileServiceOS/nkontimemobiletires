// src/components/ToastHost.tsx

import type { ToastKind } from '@/types';

export interface ToastMessage {
  id: number;
  msg: string;
  kind?: ToastKind;
}

const BG: Record<string, string> = {
  err: 'linear-gradient(135deg,#ef4444,#dc2626)',
  ok: 'linear-gradient(135deg,#22c55e,#16a34a)',
  info: 'linear-gradient(135deg,#3b82f6,#2563eb)',
};

/** Toasts sit above the bottom nav and ignore pointer events, so a toast
 *  landing mid-tap never eats the tap. */
export function ToastHost({ toasts }: { toasts: ToastMessage[] }) {
  return (
    <div
      style={{
        position: 'fixed', bottom: 88, left: 0, right: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
        pointerEvents: 'none', zIndex: 9999, padding: '0 16px',
      }}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          style={{
            background: BG[t.kind || 'info'] || BG.info,
            color: '#fff', padding: '10px 20px', borderRadius: 24,
            fontSize: 13, fontWeight: 600,
            boxShadow: '0 6px 20px rgba(0,0,0,.45)',
            animation: 'toastIn .25s ease', maxWidth: '100%',
          }}
        >
          {t.msg}
        </div>
      ))}
    </div>
  );
}
